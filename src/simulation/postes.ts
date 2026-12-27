import { MURS, TOITS } from '../donnees/materiaux';
import type { IdMetier } from '../donnees/metiers';
import type { EtatJeu } from '../jeu/contrat';
import { type PlanMaison, contoursMonde } from '../modele';
import { centreDeGravite, contient, versMonde } from '../modele/geometrie';
import { placerOuvertures, segmentsMur } from '../modele/plan';
import { rayonTotal } from '../modele/regles';
import { aire } from '../rendu/formes';
import type { Vec } from '../rendu/contrat';
// La géométrie du toit seulement : la simulation ne dessine rien.
import { type Pan, calculerToit } from '../rendu/maison/geometrie-toit';
import type { Pose as PoseDessin } from '../rendu/personnages/poses';
import type { Objet } from '../rendu/personnages/roles';
import { EMPRISE } from './donnees/caravane';
import { tourDe } from './chantiers';
import type { Chantier, Parcelle, Perche, Personne, PosteTenu } from './contrat';
import { A_L_ETROIT, ECHAFAUDAGE, ECHELLE, GESTES_REPLI, type Geste, MONTEE, PAS_TOIT, PLANCHE, ROLES_CHAMP, ROLES_MAISON, type RoleChantier, TOUR_PASSEUR } from './donnees/postes';
import { type Grille, caseLibre, coutEn, grilleDe, pointCase, voieLibre } from './grille';
import { type Monde, grille } from './monde';
import { besoinDe } from './chantiers';
import { ABATTAGE } from './donnees/travaux';
import type { Travail } from './travaux';

/**
 * Qui fait quoi, et où, quand on bâtit une maison : l'un pose sur le toit, un autre lui monte les pièces, un autre scie. Rien ici ne change
 * ce que vaut une heure d'ouvrage. Les places suivent le dessin du chantier (`src/rendu/chantiers/maison.ts`) : son échelle, son tréteau,
 * l'ordre dans lequel il couvre les pans.
 */

const entre = (a: Vec, b: Vec, t: number): Vec => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const long = (a: Vec, b: Vec): number => Math.hypot(b.x - a.x, b.y - a.y);
const borner = (x: number): number => Math.max(0, Math.min(1, x));

// ───────────── La maison, vue par ceux qui la bâtissent ─────────────

export interface Appui {
  /** Où l'on met le pied à l'échelle, et où l'on arrive en haut. */
  pied: Vec;
  tete: Vec;
}
interface Plan {
  echelle: Appui | null;
  echafaudage: (Appui & { a: Vec; b: Vec }) | null;
  /** Le tréteau de sciage, et ceux des portes et volets : où se tenir, et quoi regarder. */
  treteau: { ou: Vec; vers: Vec };
  menuiseries: { ou: Vec; vers: Vec };
  /** Pans dans l'ordre où le dessin les couvre, et combien le sont avant les portes. */
  pans: { pan: Pan; poly: Vec[]; haut: number }[];
  moitie: number;
  chevrons: { p: Vec; h: number; cap: number }[];
  faitage: [Vec, Vec] | null;
  murs: number;
  ouvertures: { type: string; dehors: Vec; vers: Vec }[];
}
const plans = new WeakMap<PlanMaison, Plan>();
const valeur = (f: Pan['altitude'], p: Vec): number => Math.max(0, f.a * p.x + f.b * p.y + f.c);
/** Le trait où une droite traverse un polygone convexe. */
function traverser(poly: readonly Vec[], o: Vec, d: Vec): [Vec, Vec] | null {
  const ts: number[] = [];
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length]!;
    const [ex, ey] = [b.x - a.x, b.y - a.y];
    const k = d.x * ey - d.y * ex;
    if (Math.abs(k) < 1e-9) return;
    const s = ((a.x - o.x) * d.y - (a.y - o.y) * d.x) / k;
    if (s > -1e-9 && s < 1 + 1e-9) ts.push(((a.x - o.x) * ey - (a.y - o.y) * ex) / k);
  });
  if (ts.length < 2) return null;
  const [t0, t1] = [Math.min(...ts), Math.max(...ts)];
  return [{ x: o.x + d.x * t0, y: o.y + d.y * t0 }, { x: o.x + d.x * t1, y: o.y + d.y * t1 }];
}
export function planDuChantier(h: PlanMaison): Plan {
  const connu = plans.get(h);
  if (connu) return connu;
  const segments = segmentsMur(h);
  const dehors = segments.filter((s) => s.type === 'exterieur' && (s as { genre?: string }).genre !== 'poteaux').sort((p, q) => long(q.a, q.b) - long(p.a, p.b));
  const pts = (dehors.length ? dehors : segments).flatMap((s) => [s.a, s.b]);
  const [x1, y1] = [Math.max(...pts.map((p) => p.x)), Math.max(...pts.map((p) => p.y))];
  const ouvertures = placerOuvertures(h, segments);
  // Comme le dessin : l'échafaudage devant la plus longue façade sans porte, l'échelle sur une autre.
  const longues = dehors.filter((s) => !ouvertures.some((o) => o.segment === s && o.ouverture.type === 'porte'));
  const f = longues.find((s) => long(s.a, s.b) > 2.4) ?? dehors[0];
  const autre = dehors.find((s) => s !== f && long(s.a, s.b) > 1.8) ?? f;
  const l = ECHELLE.base + ECHELLE.haut * ECHELLE.pente;
  const appuyer = (s: (typeof dehors)[number], t: number): Appui => {
    const e = entre(s.a, s.b, t);
    const n = s.normale;
    return { pied: { x: e.x + n.x * (0.12 + l + 0.25), y: e.y + n.y * (0.12 + l + 0.25) }, tete: { x: e.x - n.x * 0.15, y: e.y - n.y * 0.15 } };
  };
  const surface = h.pieces.reduce((s, p) => s + Math.abs(aire(p.contour)), 0);
  const pierre = dehors.some((s) => ECHAFAUDAGE.textures.has(MURS[s.mur]?.texture ?? ''));
  let toit: ReturnType<typeof calculerToit> | null = null;
  try {
    toit = h.pieces.length ? calculerToit(h.pieces, segments, TOITS[h.toit]?.debord) : null;
  } catch {
    toit = null; // une forme que le dessin non plus ne sait pas couvrir
  }
  // Les pans d'un même plan se couvrent ensemble, les plus grands d'abord.
  const groupes: { membres: Pan[]; surface: number }[] = [];
  for (const pan of toit?.pans ?? []) {
    const s = pan.visibles.reduce((n, q) => n + Math.abs(aire(q)), 0);
    if (!s) continue;
    const meme = groupes.find((q) => Math.hypot(q.membres[0]!.altitude.a - pan.altitude.a, q.membres[0]!.altitude.b - pan.altitude.b, q.membres[0]!.altitude.c - pan.altitude.c) < 0.01);
    if (meme) [meme.surface] = [meme.surface + s, meme.membres.push(pan)];
    else groupes.push({ membres: [pan], surface: s });
  }
  groupes.sort((p, q) => q.surface - p.surface);
  const total = groupes.reduce((s, p) => s + p.surface, 0);
  let moitie = 0;
  for (let s = 0; moitie < groupes.length - 1 && s < total * 0.5; moitie++) s += groupes[moitie]!.surface;
  const pans = groupes.map(({ membres }) => {
    const [pan, poly] = membres.flatMap((p) => p.visibles.map((v) => [p, v] as const)).sort((p, q) => Math.abs(aire(q[1])) - Math.abs(aire(p[1])))[0]!;
    return { pan, poly, haut: Math.max(0.1, ...poly.map((q) => valeur(pan.altitude, q))) };
  });
  const chevrons = pans.flatMap(({ pan, poly }) => {
    const d = { x: Math.cos(pan.angle), y: Math.sin(pan.angle) };
    const n = { x: -d.y, y: d.x };
    const ts = poly.map((p) => (p.x - pan.egout.x) * n.x + (p.y - pan.egout.y) * n.y);
    const r: { p: Vec; h: number; cap: number }[] = [];
    for (let k = Math.ceil((Math.min(...ts) + 0.3) / 0.56); k * 0.56 < Math.max(...ts) - 0.3; k++) {
      const s = traverser(poly, { x: pan.egout.x + n.x * k * 0.56, y: pan.egout.y + n.y * k * 0.56 }, d);
      if (s) r.push({ p: entre(s[0], s[1], 0.5), h: valeur(pan.altitude, entre(s[0], s[1], 0.5)), cap: pan.angle + Math.PI });
    }
    return r;
  });
  const faite = (toit?.lignes ?? []).filter((x) => x.type === 'faitage').sort((p, q) => long(q.a, q.b) - long(p.a, p.b))[0];
  const p: Plan = {
    echelle: autre && toit ? appuyer(autre, 0.16) : null,
    echafaudage: f && (surface > ECHAFAUDAGE.surface || pierre) ? ((n, c) => {
      const d = 0.15 + 0.55;
      const m = Math.min(long(f.a, f.b) * 0.82, 5) / 2 - 0.4;
      const u = { x: (f.b.x - f.a.x) / long(f.a, f.b), y: (f.b.y - f.a.y) / long(f.a, f.b) };
      const [a, b] = [{ x: c.x + n.x * d - u.x * m, y: c.y + n.y * d - u.y * m }, { x: c.x + n.x * d + u.x * m, y: c.y + n.y * d + u.y * m }];
      return { a, b, pied: { x: a.x + n.x * 0.95, y: a.y + n.y * 0.95 }, tete: a };
    })(f.normale, entre(f.a, f.b, 0.5)) : null,
    treteau: { ou: { x: x1 - 1, y: y1 + 3.1 }, vers: { x: x1 - 1, y: y1 + 2.4 } },
    menuiseries: { ou: { x: x1 - 1.5, y: y1 + 2.8 }, vers: { x: x1 - 1.5, y: y1 + 2 } },
    pans, moitie: Math.max(1, moitie), chevrons, faitage: faite ? [faite.a, faite.b] : null, murs: MURS[dehors[0]?.mur ?? '']?.hauteur ?? 2.2,
    ouvertures: ouvertures.map((o) => ({ type: o.ouverture.type, dehors: { x: o.centre.x + o.segment.normale.x * 0.95, y: o.centre.y + o.segment.normale.y * 0.95 }, vers: { x: o.centre.x, y: o.centre.y } })),
  };
  plans.set(h, p);
  return p;
}

// ───────────── Là-haut, à l'endroit qui se pose ─────────────

/** Part de la charpente où les chevrons commencent à se poser, comme le dessin : avant, on n'a que le mur sous les pieds. */
const CHEVRONS = { des: 0.46 };
/** Un point du toit, et sa hauteur (m) au-dessus du sol. */
interface Lahaut {
  p: Vec;
  h: number;
  geste: Geste;
  objet?: Objet;
  /** Où il regarde, dans le repère de la maison : vers le faîte, ou le long de sa poutre. */
  cap?: number;
}
/** Sur un pan fait à la part `fait` : au bord de ce qui vient d'être posé, en allant et venant le long des rangs. */
function surLePan(q: Plan['pans'][number], fait: number, geste: Geste, objet?: Objet): Lahaut {
  const { pan, poly, haut } = q;
  const rangs = Math.max(1, Math.ceil(haut / 0.4));
  const x = Math.min(0.999, Math.max(0, fait)) * rangs;
  const f = x - Math.floor(x);
  const alt = Math.max(0.18, Math.min(haut * 0.88, (Math.floor(x) + 0.5) * (haut / rangs)));
  const a = pan.altitude;
  const k = (alt - (a.a * pan.egout.x + a.b * pan.egout.y + a.c)) / (a.a * a.a + a.b * a.b);
  const s = traverser(poly, { x: pan.egout.x + a.a * k, y: pan.egout.y + a.b * k }, { x: -Math.sin(pan.angle), y: Math.cos(pan.angle) });
  return { p: s ? entre(s[0], s[1], 0.14 + 0.72 * (Math.floor(x) % 2 ? 1 - f : f)) : centreDeGravite([poly]), h: alt, geste, cap: pan.angle + Math.PI, ...(objet && { objet }) };
}
/** Où en est le toit à cette étape : l'endroit qui se pose, pour le premier puis le second couvreur. Null : rien à faire là-haut. */
function auToit(q: Plan, etape: string, part: number, second: boolean, chaume: boolean): Lahaut | null {
  if (!q.pans.length) return null;
  const pose: Geste = chaume ? 'couvrir_toit' : 'clouer_charpente';
  const objet: Objet = chaume ? 'gerbe' : 'planche';
  const n = q.pans.length;
  const pan = (i: number, fait: number, geste: Geste, o?: Objet): Lahaut => surLePan(q.pans[(second && n > 1 ? i + 1 : i) % n]!, second && n === 1 ? (fait + 0.5) % 1 : fait, geste, o);
  switch (etape) {
    case 'charpente': {
      // Tant que rien ne porte, il reste sur la tête du mur, près de l'échelle : le second travaille au sol. Puis sur le dernier chevron cloué.
      if (part < CHEVRONS.des) {
        if (second || !q.echelle) return null;
        const { pied, tete } = q.echelle;
        const l = long(pied, tete) || 1;
        const u = { x: -(tete.y - pied.y) / l, y: (tete.x - pied.x) / l };
        const c = centreDeGravite(q.pans.map((x) => x.poly));
        const sens = (c.x - tete.x) * u.x + (c.y - tete.y) * u.y < 0 ? -0.9 : 0.9;
        return { p: { x: tete.x + u.x * sens, y: tete.y + u.y * sens }, h: 0, geste: 'clouer_charpente', cap: Math.atan2(u.y * sens, u.x * sens) };
      }
      const c = q.chevrons;
      const poses = borner((part - CHEVRONS.des) / (1 - CHEVRONS.des)) * c.length;
      const la = c[Math.max(0, Math.floor(second ? poses / 2 : poses) - 1)];
      return la ? { ...la, geste: 'clouer_charpente' } : null;
    }
    case 'toit_bas': return part < 0.6 ? pan(0, part / 0.6, 'clouer_charpente') : pan(0, 0.42 * ((part - 0.6) / 0.4), pose, objet);
    case 'toit': {
      const x = Math.min(0.999, part) * q.moitie;
      const [i, f] = [Math.floor(x), x % 1];
      return pan(i, i ? f : 0.42 + 0.58 * f, pose, objet);
    }
    case 'portes': {
      const reste = n - q.moitie;
      if (reste <= 0) return null;
      const x = Math.min(0.999, part) * reste;
      return surLePan(q.pans[q.moitie + Math.floor(x)]!, x % 1, pose, objet);
    }
    case 'fenetres': return q.faitage ? { p: entre(q.faitage[0], q.faitage[1], 0.08 + 0.84 * part), h: Math.max(...q.pans.map((x) => x.haut)) * 0.95, geste: pose, objet, cap: Math.atan2(q.faitage[1].y - q.faitage[0].y, q.faitage[1].x - q.faitage[0].x) } : null;
    default: return null;
  }
}

// ───────────── Les rôles ─────────────

/** Où se tient quelqu'un, ce qu'il regarde, et ce qu'il fait. */
export interface Place {
  /** Au sol : là où il se tient, ou au pied de ce qu'il grimpe. */
  sol: Vec;
  vers: Vec;
  geste: Geste;
  objet?: Objet;
  /** Là-haut (monde), et sa hauteur (m). */
  haut?: { p: Vec; h: number; ou: Perche['ou']; appui: Appui; cap?: number };
}
/** Une place où l'on tient debout, au plus près de celle-ci ; null si tout est pris. */
function debout(etat: EtatJeu, g: Grille, h: PlanMaison, p: Vec, dedans = false): Vec | null {
  const bon = (q: Vec): boolean => coutEn(g, q) > 0 && contoursMonde(h).some((c) => contient(c, q)) === dedans;
  // Au point de passage de sa case : on s'y arrête exactement, et deux places voisines ne se touchent pas.
  const la = pointCase(g, Math.floor(p.x), Math.floor(p.y));
  if (bon(la)) return la;
  const q = dedans ? null : caseLibre(g, p, 2);
  return q && bon(q) ? q : null;
}
/** La place d'un rôle à ce point du chantier ; null si elle n'existe pas ici (pas d'échelle, plus de pan à couvrir). */
export function placeDuRole(etat: EtatJeu, c: Chantier, h: PlanMaison, role: RoleChantier, part: number, tour = 0): Place | null {
  const g = grilleDe(etat);
  const q = planDuChantier(h);
  const monde = (p: Vec): Vec => versMonde(h, p);
  const murs = tourDe(etat, h);
  const centre = centreDeGravite(contoursMonde(h));
  const matiere = h.pieces[0]?.mur ?? 'bois';
  const pierre = ECHAFAUDAGE.textures.has(MURS[matiere]?.texture ?? '');
  const mur = (decalage: number, geste_: Geste): Place | null => {
    const geste = pierre && geste_ === 'marteler' && (c.etape === 'murs' || c.etape === 'murs_bas') ? 'maconner' : geste_;
    if (!murs.length) return null;
    const w = murs[(Math.min(murs.length - 1, Math.floor(part * murs.length)) + Math.round(decalage * murs.length)) % murs.length]!;
    const p = debout(etat, g, h, w) ?? w;
    return { sol: p, vers: centre, geste };
  };
  const au = (x: { ou: Vec; vers: Vec }, geste: Geste): Place | null => { const sol = debout(etat, g, h, monde(x.ou)); return sol && { sol, vers: monde(x.vers), geste }; };
  const grimper = (a: Appui | null, x: Lahaut | null, ou: Perche['ou'], pas = 0): Place | null => {
    if (!a || !x) return null;
    const pied = monde(a.pied);
    const sol = pas ? debout(etat, g, h, { x: pied.x + (monde(a.tete).y - pied.y) * pas, y: pied.y - (monde(a.tete).x - pied.x) * pas }) : debout(etat, g, h, pied);
    return sol && { sol, vers: monde(a.tete), geste: x.geste, ...(x.objet && { objet: x.objet }), haut: { p: monde(x.p), h: q.murs * 0.92 + x.h * 0.85, ou, ...(x.cap !== undefined && { cap: x.cap + h.angle }), appui: { pied, tete: monde(a.tete) } } };
  };
  const chaume = h.toit === 'chaume';
  const baie = (type: 'porte' | 'fenetre', geste: Geste): Place | null => {
    const l = q.ouvertures.filter((o) => o.type === type);
    const o = l[Math.min(l.length - 1, Math.floor(part * l.length))];
    const sol = o && debout(etat, g, h, monde(o.dehors));
    return sol ? { sol, vers: monde(o.vers), geste } : null;
  };
  switch (role) {
    case 'base': return null;
    case 'mur': return mur(0, 'marteler');
    case 'mur_face': return mur(0.5, 'marteler');
    case 'mur_suite': return mur(0.25, 'marteler');
    case 'piquet': return mur(0, 'marteler');
    case 'cordeau': return mur(0.5, 'tendre_cordeau');
    case 'tranchee': return mur(0, 'becher');
    case 'tranchee_face': return mur(0.5, 'becher');
    case 'tranchee_suite': return mur(0.25, 'becher');
    case 'mur_haut': return grimper(q.echafaudage, q.echafaudage && { p: entre(q.echafaudage.a, q.echafaudage.b, 0.5 - 0.5 * Math.cos(part * Math.PI * 4)), h: 0, geste: pierre ? 'maconner' : 'marteler' }, 'echafaudage') ?? mur(0.75, 'marteler');
    case 'scier': return au(q.treteau, 'scier');
    case 'raboter': return au(q.menuiseries, 'scier');
    case 'matiere': {
      // Au tas : gâcher le torchis, tailler la pierre, lier les bottes, fendre les bardeaux.
      const d = Math.hypot(c.x - centre.x, c.y - centre.y) || 1;
      const sol = debout(etat, g, h, { x: c.x + ((c.x - centre.x) / d) * 1.5, y: c.y + ((c.y - centre.y) / d) * 1.5 });
      const geste: Geste = c.etape === 'toit' || c.etape === 'toit_bas' ? (chaume ? 'botteler' : 'marteler') : matiere === 'bois' ? 'scier' : matiere === 'torchis' || matiere === 'colombages' ? 'gacher_torchis' : 'tailler_pierre';
      return sol && { sol, vers: { x: c.x, y: c.y }, geste };
    }
    case 'toit': return grimper(q.echelle, auToit(q, c.etape, part, false, chaume), 'toit');
    case 'toit_second': return grimper(q.echelle, auToit(q, c.etape, part, true, chaume), 'toit');
    case 'passeur': {
      if (!q.echelle) return null;
      const [pied, tete] = [monde(q.echelle.pied), monde(q.echelle.tete)];
      const x = grimper(q.echelle, { p: q.echelle.tete, h: 0, geste: 'monter_piece', objet: chaume && c.etape !== 'charpente' ? 'gerbe' : 'chevron' }, 'echelle', 0.45);
      return x && { ...x, haut: { ...x.haut!, p: entre(pied, tete, 0.7), h: q.murs * 0.65 } };
    }
    case 'porte': return baie('porte', 'marteler');
    case 'fenetre': return baie('fenetre', 'marteler');
    case 'navette': {
      const v = etat.simulation?.caravane;
      if (!v) return null;
      const la = { x: v.x + EMPRISE.decharge.x, y: v.y + EMPRISE.decharge.y };
      const d = Math.hypot(c.x - centre.x, c.y - centre.y) || 1;
      const sol = debout(etat, g, h, tour % 2 ? { x: c.x + ((c.x - centre.x) / d) * 1.4, y: c.y + ((c.y - centre.y) / d) * 1.4 } : la);
      return sol && { sol, vers: tour % 2 ? centre : { x: v.x, y: v.y }, geste: 'cueillir', objet: 'planche' };
    }
    case 'sol': case 'sol_2': case 'sol_3': case 'sol_4': {
      const l = contoursMonde(h);
      const piece = l[Math.min(l.length - 1, Math.floor(part * l.length))]!;
      const o = centreDeGravite([piece]);
      const k = ['sol', 'sol_2', 'sol_3', 'sol_4'].indexOf(role);
      // Chacun son coin de la pièce, un peu en retrait des murs.
      const coins = piece.map((p) => entre(o, p, 0.42)).filter((p) => contient(piece, p));
      const p = coins.length ? coins[(k * Math.max(1, Math.round(coins.length / 4)) + Math.floor(part * l.length * 4)) % coins.length]! : o;
      const sol = debout(etat, g, h, p, true);
      return sol ? { sol, vers: o, geste: h.pieces[0]?.sol === 'terre_battue' ? 'becher' : 'marteler' } : null;
    }
  }
}
/** Les rôles d'une étape, du plus utile au moins utile, pour tant de personnes. Seul, on fait tour à tour ce que l'étape demande. */
export function rolesDe(etat: EtatJeu, c: Chantier, h: PlanMaison): readonly RoleChantier[] {
  if (c.transforme && !['sols', 'piquets', 'fondations'].includes(c.etape)) return ROLES_MAISON.retouche;
  const l = ROLES_MAISON[c.etape as keyof typeof ROLES_MAISON] ?? ROLES_MAISON.retouche;
  const monte = !!etat.simulation?.caravane?.maisons.some((x) => x.id === h.id && Object.keys(x.pris).length > 0);
  // Ce qui vient tout fait ne se scie pas : on le porte.
  return monte ? l.map((r) => (r === 'scier' || r === 'matiere' || r === 'raboter' ? 'navette' : r)) : l;
}
/** Celui que joue vraiment le premier : seul, il scie d'abord, puis monte ; il passe du toit à la porte. */
export function roleDuMoment(role: RoleChantier, etape: string, part: number, seul: boolean, monte: boolean): RoleChantier {
  if (role !== 'toit') return role;
  if (etape === 'charpente' && seul && !monte && part < 0.25) return 'scier';
  if ((etape === 'portes' || etape === 'fenetres') && seul) return Math.floor(part * 4) % 2 ? (etape === 'portes' ? 'porte' : 'fenetre') : 'toit';
  return role;
}
const PREFERE: Readonly<Partial<Record<IdMetier, readonly RoleChantier[]>>> = {
  menuisier: ['scier', 'raboter', 'porte', 'fenetre'], bucheron: ['scier'], charpentier: ['toit', 'toit_second', 'mur'], macon: ['mur', 'mur_haut', 'tranchee', 'matiere'], tailleur_pierre: ['matiere'], paysan: ['matiere', 'navette', 'passeur'],
};
/** Le rôle à prendre en arrivant : le premier d'abord, puis celui de son métier, sinon le suivant de la liste. */
export function choisirRole(p: Personne, libres: readonly RoleChantier[], premier: RoleChantier | undefined): RoleChantier | undefined {
  if (premier !== undefined && libres.includes(premier)) return premier;
  for (const [metier, l] of Object.entries(PREFERE) as [IdMetier, readonly RoleChantier[]][]) if (p.metiers[metier] !== undefined && metier !== 'paysan') { const r = l.find((x) => libres.includes(x)); if (r) return r; }
  return libres[0];
}

// ───────────── Monter et descendre ─────────────

/** Avance là-haut de tant de minutes. `vers` : où il veut aller sur le toit ; null : il redescend. Undefined : le voilà par terre. */
export function avancerPerche(q: Perche, minutes: number): Perche | undefined {
  let reste = minutes;
  let { ou, x, y, t } = q;
  const vers = q.vers;
  const surEchelle = q.ou === 'echelle' || q.t < 1;
  if (vers) {
    if (surEchelle) {
      // Le passeur s'arrête en haut de l'échelle ; les autres prennent pied sur le toit.
      const haut = q.but === 'echelle' ? 0.7 : 1;
      const d = Math.min(reste, Math.max(0, haut - t) * MONTEE);
      [t, reste] = [Math.min(haut, t + d / MONTEE), reste - d];
      ({ x, y } = entre(q.pied, q.tete, t));
      if (t < haut - 1e-9 || q.but === 'echelle') return { ...q, x, y, t, ou: 'echelle' };
      [ou, t] = [q.but, 1];
    }
    const d = Math.hypot(vers.x - x, vers.y - y);
    const k = d > 1e-9 ? Math.min(1, (reste * PAS_TOIT) / d) : 1;
    return { ...q, ou, t, x: x + (vers.x - x) * k, y: y + (vers.y - y) * k };
  }
  if (!surEchelle) {
    const d = Math.hypot(q.tete.x - x, q.tete.y - y);
    const pris = Math.min(reste, d / (PAS_TOIT * 2));
    const k = d > 1e-9 ? Math.min(1, (pris * PAS_TOIT * 2) / d) : 1;
    [x, y, reste] = [x + (q.tete.x - x) * k, y + (q.tete.y - y) * k, reste - pris];
    if (k < 1 - 1e-9) return { ...q, x, y };
  }
  t = Math.max(0, t - reste / MONTEE);
  ({ x, y } = entre(q.pied, q.tete, t));
  return t > 1e-9 ? { ...q, ou: 'echelle', x, y, t } : undefined;
}
export const poserPerche = (p: Place): Perche => ({ ou: 'echelle', but: p.haut!.ou, x: p.sol.x, y: p.sol.y, t: 0, h: p.haut!.h, pied: p.sol, tete: p.haut!.appui.tete, vers: p.haut!.p });

// ───────────── Dans les champs, autour d'un arbre ─────────────

/** Décalage dans le champ et geste du n-ième : l'un bêche, l'autre sème derrière, un troisième ouvre l'autre moitié. */
export function auChamp(genre: string, rang: number): { decalage: number; geste: Geste } | null {
  const l = (ROLES_CHAMP as Readonly<Record<string, readonly { decalage: number; geste: Geste }[]>>)[genre];
  return l ? l[rang % l.length]! : null;
}
export const gesteDessine = (geste: Geste, connues: Readonly<Record<string, unknown>>): PoseDessin => (Object.hasOwn(connues, geste) ? (geste as PoseDessin) : GESTES_REPLI[geste as keyof typeof GESTES_REPLI] ?? (geste as PoseDessin));

// ───────────── Le poste de chacun ─────────────

const avecPoste = (m: Pick<Monde, 'sim'>, p: Personne, cle: string, travail: string): Personne[] => m.sim.personnes.filter((q) => q.id !== p.id && q.activite.genre === 'travailler' && q.activite.cle === travail && q.poste?.cle === cle);
export interface PosteDeChantier {
  poste: PosteTenu;
  /** Le rôle joué en ce moment : seul, on passe de l'un à l'autre. */
  role: RoleChantier;
  place: Place | null;
  /** Ce que vaut son heure ici : le quatrième gêne un peu les autres. */
  rendement: number;
}
const partDe = (etat: EtatJeu, c: Chantier): number => ((b) => (b && b.heures > 0 ? Math.min(0.999, c.fait / b.heures) : 0))(besoinDe(etat, c));
/** Le poste qu'il tient dans cette maison, ou celui qu'il prend. Null : ce n'est pas une maison. */
export function posteAuChantier(m: Pick<Monde, 'sim' | 'etat'>, p: Personne, cle: string, prendre = true): PosteDeChantier | null {
  const c = m.sim.chantiers.find((x) => x.id === cle.slice(2));
  const h = c?.genre === 'maison' ? m.etat.maisons.find((x) => x.id === c.id) : undefined;
  if (!c || !h) return null;
  const ici = `${cle}/${c.etape}`;
  const autres = avecPoste(m, p, ici, cle);
  const roles = rolesDe(m.etat, c, h);
  const libres = [...roles];
  for (const q of autres) { const i = libres.indexOf(q.poste!.role as RoleChantier); if (i >= 0) libres.splice(i, 1); }
  // Revenu d'un repas, il trouve parfois sa place prise.
  let poste = p.poste?.cle === ici && (!prendre || p.poste.role === 'base' || libres.includes(p.poste.role as RoleChantier)) ? p.poste : undefined;
  if (!poste && !prendre) return null;
  // Le premier rôle est vacant : quelqu'un le reprend au quart d'heure suivant.
  const vacant = prendre && poste && poste.role !== 'base' && poste.role !== roles[0] && libres.includes(roles[0]!) && m.sim.pas % 15 === 0 && !autres.some((q) => m.sim.personnes.indexOf(q) < m.sim.personnes.findIndex((x) => x.id === p.id));
  if (!poste || vacant) poste = { cle: ici, role: choisirRole(p, libres, roles[0]) ?? 'base' };
  const part = partDe(m.etat, c);
  const role = roleDuMoment(poste.role as RoleChantier, c.etape, part, !autres.length, roles.includes('navette'));
  return { poste, role, rendement: (roles as readonly string[]).indexOf(poste.role) >= A_L_ETROIT.des || poste.role === 'base' ? A_L_ETROIT.part : 1, place: placeDuRole(m.etat, c, h, role, part, poste.tour) ?? (role !== poste.role || role === 'toit' ? placeDuRole(m.etat, c, h, 'mur', part) : role === 'toit_second' ? placeDuRole(m.etat, c, h, 'mur_face', part) : null) };
}
/** Le passeur est-il en haut en ce moment ? */
export const passeurEnHaut = (pas: number): boolean => Math.floor(pas / TOUR_PASSEUR) % 2 === 0;

/**
 * Où se met le n-ième autour d'un potager : il n'a pas de cases, on le travaille du bord. Les deux premiers se font face de part et d'autre
 * de la planche, les deux suivants ouvrent l'autre moitié ; chacun longe la sienne à mesure que l'ouvrage avance. Null : rien où se mettre là
 * (un mur, une clôture, l'eau), il reste près de la planche.
 */
function bordDuPotager(m: Pick<Monde, 'etat'>, g: Grille, p: Parcelle, rang: number, part: number): Vec | null {
  const e = m.etat.exterieurs.find((x) => x.id === p.exterieurId);
  const r = e ? rayonTotal(e) : Math.sqrt(p.surface / (PLANCHE.long * PLANCHE.large));
  const [u, v] = [((((rang >> 1) % 2) + part) / 2 - 0.5) * r * PLANCHE.long, (rang % 2 ? -1 : 1) * ((r * PLANCHE.large) / 2 + PLANCHE.bord)];
  const [c, s] = [Math.cos(e?.angle ?? 0), Math.sin(e?.angle ?? 0)];
  const q = { x: p.x + u * c - v * s, y: p.y + u * s + v * c };
  return coutEn(g, q) > 0 && voieLibre(g, p, q) ? q : null;
}
/** À plusieurs dans un champ ou autour d'un arbre : le rang de chacun, où il se met, et son geste. Null : rien de particulier. */
export function posteEnEquipe(m: Pick<Monde, 'sim' | 'etat' | 'labours'>, p: Personne, t: Pick<Travail, 'cle' | 'genre' | 'x' | 'y' | 'portee' | 'heures' | 'fait'>, prendre = true): { poste: PosteTenu; geste?: Geste; but?: Vec & { portee: number } } | null {
  if (t.cle[0] !== 'p' && !(t.cle[0] === 't' && t.genre === 'abattre')) return null;
  const ici = `${t.cle}/${t.genre}`;
  const autres = avecPoste(m, p, ici, t.cle);
  if (p.poste?.cle !== ici && !prendre) return null;
  const pris = new Set(autres.map((q) => q.poste!.role));
  const tenu = p.poste?.cle === ici && (!prendre || !pris.has(p.poste.role));
  let rang = tenu ? Number(p.poste!.role) : 0;
  if (!tenu) while (pris.has(String(rang))) rang++;
  // Le premier est parti : le suivant prend sa place.
  else if (rang > 0 && !pris.has('0') && !autres.some((q) => Number(q.poste!.role) < rang)) rang = 0;
  const poste: PosteTenu = p.poste?.cle === ici && p.poste.role === String(rang) ? p.poste : { cle: ici, role: String(rang) };
  if (!autres.length && !rang) return { poste };
  const part = t.heures > 0 ? Math.min(0.999, t.fait / t.heures) : 0;
  const g = grille(m as Monde);
  if (t.cle[0] === 't') {
    const premier = autres.find((q) => q.poste!.role === '0');
    const geste: Geste = part < ABATTAGE.debout ? 'bucheronner' : part < ABATTAGE.ebranche ? (rang % 2 ? 'botteler' : 'ebrancher') : rang % 2 ? 'botteler' : 'scier';
    if (!rang || !premier) return { poste, geste };
    // De l'autre côté du tronc.
    const a = Math.atan2(premier.y - t.y, premier.x - t.x) + Math.PI;
    const q = { x: t.x + Math.cos(a) * (t.portee - 0.2), y: t.y + Math.sin(a) * (t.portee - 0.2) };
    return { poste, geste, ...(coutEn(g, q) > 0 && { but: { ...q, portee: 0.8 } }) };
  }
  const champ = m.sim.parcelles.find((x) => x.id === t.cle.slice(2));
  const role = champ && auChamp(t.genre, rang);
  if (!champ || !role) return { poste };
  const n = champ.cases.length;
  if (!n) {
    const q = bordDuPotager(m, g, champ, rang, part);
    return { poste, geste: role.geste, ...(q && { but: { ...q, portee: 0.8 } }) };
  }
  const saut = Math.sign(role.decalage) * Math.max(rang ? 3 : 0, Math.abs(role.decalage) * n);
  const k = champ.cases[(((Math.floor(part * n + saut) % n) + n) % n)]!;
  const q = pointCase(g, k.x, k.y);
  return { poste, geste: role.geste, ...(coutEn(g, q) > 0 && { but: { ...q, portee: 0.8 } }) };
}
/** L'échelle et l'échafaudage d'une maison en chantier, là où les gens y montent (monde). Null : aucun à cette étape. */
export function appuisDuChantier(etat: EtatJeu, id: string): { echelle?: Appui; echafaudage?: Appui & { a: Vec; b: Vec } } | null {
  const c = etat.simulation?.chantiers.find((x) => x.id === id && x.genre === 'maison');
  const h = c && etat.maisons.find((x) => x.id === id);
  if (!c || !h || c.transforme || !['murs', 'charpente', 'toit_bas', 'toit', 'portes', 'fenetres'].includes(c.etape)) return null;
  const q = planDuChantier(h);
  const monde = (p: Vec): Vec => versMonde(h, p);
  return { ...(q.echelle && { echelle: { pied: monde(q.echelle.pied), tete: monde(q.echelle.tete) } }), ...(q.echafaudage && { echafaudage: { pied: monde(q.echafaudage.pied), tete: monde(q.echafaudage.tete), a: monde(q.echafaudage.a), b: monde(q.echafaudage.b) } }) };
}
