import type { Enclos, Region } from '../../simulation';
import { type Etable, POULAILLER, dansLaRegion, etablesDe, objetsDeLEnclos, regionEnclos } from '../../simulation';
import { climatDe } from '../../modele';
import { graineTexte, hacher } from '../../rendu/alea';
import type { Env, Vec } from '../../rendu/contrat';
import { creerCanevas } from '../../rendu/canevas';
import { FICHES_VOLAILLES, type Volaille, dessinerVolaille, robeDe } from '../../rendu/elevage/volailles';
import { TAILLES_FUMIER, dessinerFumier, tailleFumier } from '../../rendu/elevage/fumier';
import { type BeteDuTroupeau, FICHES_TROUPEAUX, dessinerTroupeau, robeDuTroupeau } from '../../rendu/elevage/troupeaux';
import { tourner } from '../../rendu/formes';
import { NIDS, PERCHOIRS, RAMPE } from '../../rendu/mobilier/basse-cour';
import { POSE_REPOS, type PoseAnimal } from '../../rendu/nature';
import type { EtatJeu, ExterieurPose } from '../contrat';
import type { Bete } from './animaux';
import { type Couchage, betesDuTroupeau, betesEnMain, coucher, obstaclesDe, placeDuTas } from './troupeau';

/**
 * Où se promènent les volailles. RIEN de tout cela n'est dans les règles, qui ne connaissent que des nombres par enclos : ce que l'on regarde ne change jamais ce
 * qui arrive. Chacune va d'une case de l'enclos à l'autre, s'arrête, gratte et picore ; les petits suivent leur mère ; le soir, celles qui ont une place
 * montent la rampe du poulailler et disparaissent, jusqu'au matin. Toit ouvert, on les voit sur leurs perchoirs.
 * Les troupeaux font de même, plus lentement : ils broutent longtemps au même endroit, dorment à l'étable, et l'hiver n'en sortent qu'au milieu du jour.
 * Seuls les enclos que l'on voit sont tenus : 200 bêtes ailleurs dans le pays ne coûtent rien.
 */
interface Marcheuse {
  x: number;
  y: number;
  angle: number;
  /** Où elle va, d'où, et quand elle est partie (s). Absent : elle picore. */
  vers?: Vec | undefined;
  de: Vec;
  depart: number;
  /** Jusqu'à quand elle s'arrête. */
  repos: number;
  phase: number;
  dedans: boolean;
  vue: number;
  tour: number;
}
/** Mètres par seconde, et longueur d'un cycle de pas (m). */
const ALLURE: Readonly<Record<Volaille, readonly [number, number]>> = { poule: [0.45, 0.26], coq: [0.5, 0.3], poussin: [0.6, 0.12], oie: [0.4, 0.42], oison: [0.55, 0.2] };
/** Heures où elles sortent et où elles rentrent, à quelques minutes près. */
const JOUR = [6, 20] as const;
/** Au plus, par enclos : au-delà, la cour paraît déjà pleine. */
const MONTREES = 70;
const ANGLES = 8;
/** Troupeaux : au plus par enclos, allure et longueur d'un cycle de pas, place qu'il leur faut autour d'elles (m). */
const MONTREES_TROUPEAU = 120;
const PAS_TROUPEAU: Readonly<Record<BeteDuTroupeau, readonly [number, number, number]>> = {
  vache: [0.55, 1.05, 0.8], veau: [0.7, 0.66, 0.5], mouton: [0.5, 0.56, 0.45], mi_laine: [0.5, 0.56, 0.45], tondu: [0.5, 0.56, 0.4], agneau: [0.75, 0.34, 0.3], chevre: [0.6, 0.58, 0.45], chevreau: [0.85, 0.36, 0.3], cochon: [0.45, 0.6, 0.5], porcelet: [0.65, 0.28, 0.28],
};
/** L'hiver, elles ne sortent qu'à ces heures-là. */
const JOUR_HIVER = [10, 15] as const;
/** Côté de la case, comparé à la longueur : le dessin tourné y tient, cornes et queue comprises. */
const MARGE_TROUPEAU = 1.36;
/** Mémoire laissée aux images des troupeaux, en points. */
const POINTS_MAX = 6_000_000;
interface Marche { allure: readonly [number, number]; /** Bête d'un troupeau : la place qu'il lui faut, et ce qu'elle contourne. */ ecart?: number; obstacles?: readonly (Vec & { r: number })[]; /** Où sont les autres. */ voisines?: () => readonly (Vec & { r: number })[]; /** L'endroit où l'on trait et où l'on tond : elle le laisse libre. */ cede?: Vec }

export class BasseCour {
  private readonly toutes = new Map<string, Marcheuse>();
  private purge = 0;
  private readonly images = new Map<string, HTMLCanvasElement>();
  private readonly grandes = new Map<string, HTMLCanvasElement>();
  private points = 0;
  /** Où chacune se couche, et où est le tas ; refait quand le troupeau ou l'étable change. */
  private readonly couchages = new Map<string, { cle: string; etables: readonly Etable[]; region: Region; c: Couchage; tas: Vec; objets: unknown; sauvages: unknown; obstacles: readonly (Vec & { r: number })[] }>();

  /** Les volailles à montrer à cet instant. `voit` : cet enclos est-il à l'écran ? `ouverts` : poulaillers au toit ôté. */
  betes(etat: EtatJeu, temps: number, ouverts: ReadonlySet<string>, voit: (r: Region['boite']) => boolean): Bete[] {
    const l = etat.simulation?.elevage?.enclos;
    if (!l?.length) return [];
    const res: Bete[] = [];
    for (const e of l) {
      if (!e.troupes.length && !e.fumier) continue;
      const r = regionEnclos(etat, e);
      if (!r || !voit({ x0: r.boite.x0 - 8, y0: r.boite.y0 - 8, x1: r.boite.x1 + 8, y1: r.boite.y1 + 8 })) continue;
      this.troupeau(etat, e, r, temps, ouverts, res);
      if (voit(r.boite)) this.cour(etat, e, r, temps, ouverts, res);
    }
    // Celles que l'on ne voit plus s'oublient : elles reparaîtront ailleurs dans leur enclos.
    if (temps - this.purge > 20 || temps < this.purge) {
      this.purge = temps;
      for (const [k, b] of this.toutes) if (Math.abs(temps - b.vue) > 20) this.toutes.delete(k);
    }
    return res;
  }

  private cour(etat: EtatJeu, e: Enclos, r: Region, temps: number, ouverts: ReadonlySet<string>, res: Bete[]): void {
    const abris = objetsDeLEnclos(etat, e, POULAILLER.type);
    const places = abris.length * POULAILLER.places;
    const { heure } = etat.horloge;
    let rang = 0;
    for (const t of e.troupes) {
      if (t.espece !== 'poule' && t.espece !== 'oie') continue;
      const petits = (t.petits ?? []).reduce((n, p) => n + p.nombre, 0);
      for (let k = 0; k < t.adultes + petits && rang < MONTREES; k++, rang++) {
        const petit = k >= t.adultes;
        const nom: Volaille = t.espece === 'oie' ? (petit ? 'oison' : 'oie') : petit ? 'poussin' : k === 0 && t.adultes >= 3 ? 'coq' : 'poule';
        const cle = `${e.id}/${t.espece}${petit ? 'p' : ''}${petit ? k - t.adultes : k}`;
        const graine = graineTexte(cle) % 9973;
        const abri = rang < places ? abris[Math.floor(rang / POULAILLER.places)] : undefined;
        const mere = petit && t.adultes ? this.toutes.get(`${e.id}/${t.espece}${(k - t.adultes) % t.adultes}`) : undefined;
        const nuit = heure < JOUR[0] + 0.5 * hacher(graine, 41) || heure >= JOUR[1] + 0.6 * hacher(graine, 42);
        const b = this.avancer(cle, { allure: ALLURE[nom] }, graine, r, abris, abri && dansLeMonde(abri, RAMPE), mere, nuit, t.malade !== undefined, temps);
        if (b.dedans) {
          if (abri && ouverts.has(abri.id)) res.push(this.perchee(cle, nom, graine, abri, rang % POULAILLER.places, temps));
          continue;
        }
        res.push(this.figure(cle, nom, graine, b, this.attitude(b, nom, graine, temps, nuit, t.malade !== undefined)));
      }
    }
  }

  private troupeau(etat: EtatJeu, e: Enclos, r: Region, temps: number, ouverts: ReadonlySet<string>, res: Bete[]): void {
    const betes = betesDuTroupeau(etat, e, MONTREES_TROUPEAU);
    if (!betes.length && !e.fumier) return;
    const etables = etablesDe(etat, e.id);
    const cle = betes.map((b) => b.nom.slice(0, 3) + Number(b.petit)).join('');
    let la = this.couchages.get(e.id);
    if (!la || la.cle !== cle || la.etables !== etables || la.region !== r || la.objets !== etat.exterieurs || la.sauvages !== etat.carte?.sauvages) {
      const c = coucher(etat, etables, r, betes);
      const seuil = c.places.find((x) => x)?.seuil;
      const obstacles = obstaclesDe(etat, r);
      this.couchages.set(e.id, (la = { cle, etables, region: r, c, objets: etat.exterieurs, sauvages: etat.carte?.sauvages, obstacles, tas: placeDuTas(r, e, obstacles, etables[0] && { contours: etables[0].contours, seuil: seuil ?? e }) }));
    }
    const taille = tailleFumier(e.fumier ?? 0);
    if (taille >= 0) {
      const l = TAILLES_FUMIER[taille]!.longueur;
      res.push({ cle: `fumier/${e.id}/${taille}`, ou: { x: la.tas.x, y: la.tas.y, angle: 0.4, pose: POSE_REPOS }, longueur: l, hauteur: 0.35, couche: 'sol', marcheur: false, bande: l > 1.7 ? 'grosse' : 'moyenne', marge: MARGE_TROUPEAU, peindre: (ctx, _p, env) => dessinerFumier(ctx, taille, env) });
    }
    const { heure } = etat.horloge;
    const [sort, rentre] = climatDe(etat).saison === 'hiver' ? JOUR_HIVER : JOUR;
    const enMain = betesEnMain(etat, e);
    const { obstacles, tas } = la;
    // Ni l'une sur l'autre : chacune choisit un coin d'herbe où personne n'est, ni ne va.
    const la0 = this.toutes;
    const voisines = (sauf: string): (Vec & { r: number })[] => betes.flatMap((b) => { const k = `${e.id}/${b.espece}${b.petit ? 'p' : ''}${b.rang}`; const m = k === sauf ? undefined : la0.get(k); return m && !m.dedans ? [{ ...(m.vers ?? { x: m.x, y: m.y }), r: PAS_TROUPEAU[b.nom][2] }] : []; });
    const gros = taille >= 0 ? [...obstacles, { ...tas, r: TAILLES_FUMIER[taille]!.longueur * 0.45 }] : obstacles;
    betes.forEach((b, i) => {
      const k = `${e.id}/${b.espece}${b.petit ? 'p' : ''}${b.rang}`;
      const g = graineTexte(k) % 9973;
      const [v, pas, ecart] = PAS_TROUPEAU[b.nom];
      const t = e.troupes.find((x) => x.espece === b.espece)!;
      const place = la.c.places[i];
      const nuit = heure < sort + 0.7 * hacher(g, 41) || heure >= rentre + 0.8 * hacher(g, 42);
      const mere = b.petit && t.adultes ? this.toutes.get(`${e.id}/${b.espece}${b.rang % t.adultes}`) : undefined;
      const tenue = enMain && !b.petit && enMain.espece === b.espece && enMain.rang === b.rang ? enMain : null;
      const m = this.avancer(k, { allure: [v, pas], ecart, obstacles: gros, voisines: () => voisines(k), ...(enMain && !tenue && { cede: enMain.ou }) }, g, r, [], place?.seuil, mere, nuit && !tenue, t.malade !== undefined, temps, tenue?.ou);
      if (tenue && !m.vers) m.angle = tenue.angle;
      if (m.dedans) {
        // Toit ouvert : chacune à sa place, la tête au râtelier.
        if (place && ouverts.has(place.maisonId)) res.push(this.grande(k, b.nom, g, { ...place, angle: place.angle + 0.16 * (hacher(g, 12) - 0.5) }, { ...POSE_REPOS, broute: (temps * 0.05 + hacher(g, 14)) % 1 < 0.5 && !nuit ? 1 : 0 }));
        return;
      }
      const couche = nuit || t.malade !== undefined;
      const pose: PoseAnimal = m.vers ? { ...POSE_REPOS, marche: 1, phase: Math.floor(m.phase * 4) / 4 } : tenue || couche ? POSE_REPOS : { ...POSE_REPOS, broute: (temps * 0.08 + hacher(g, 15)) % 1 < 0.75 ? 1 : 0 };
      res.push(this.grande(k, b.nom, g, m, pose));
    });
  }
  private grande(cle: string, nom: BeteDuTroupeau, g: number, ou: { x: number; y: number; angle: number }, pose: PoseAnimal): Bete {
    const f = FICHES_TROUPEAUX[nom];
    const robe = robeDuTroupeau(nom, g);
    return { cle: `troupeau/${cle}`, ou: { x: ou.x, y: ou.y, angle: ou.angle, pose }, longueur: f.longueur, hauteur: f.hauteur, couche: 'sol', marcheur: true, bande: f.longueur > 2 ? 'grosse' : 'moyenne', marge: MARGE_TROUPEAU, peindre: (ctx, p, env) => this.peindreGrande(ctx, nom, robe, 1 + (g % 3), p, env) };
  }
  /** Comme une volaille : la même attitude, la même robe et la même lumière ne se peignent qu'une fois, puis se recopient. */
  private peindreGrande(ctx: CanvasRenderingContext2D, nom: BeteDuTroupeau, robe: string, graine: number, p: PoseAnimal, env: Env): void {
    const m = ctx.getTransform();
    const k = Math.hypot(m.a, m.b);
    const huitieme = (Math.round((Math.atan2(m.b, m.a) / (2 * Math.PI)) * ANGLES) + ANGLES) % ANGLES;
    const pose: PoseAnimal = { ...POSE_REPOS, t: graine * 1.7, marche: p.marche > 0.5 ? 1 : 0, phase: p.marche > 0.5 ? Math.floor((((p.phase % 1) + 1) % 1) * 4) / 4 : 0, broute: p.broute > 0.5 ? 1 : 0 };
    const cote = Math.max(4, Math.ceil(FICHES_TROUPEAUX[nom].longueur * MARGE_TROUPEAU * k));
    const cle = `${nom}|${robe}|${graine}|${huitieme}|${cote}|${pose.marche}${pose.phase}|${pose.broute}`;
    let c = this.grandes.get(cle);
    if (!c) {
      c = creerCanevas(cote, cote) as HTMLCanvasElement;
      const d = c.getContext('2d')!;
      const a = (huitieme / ANGLES) * 2 * Math.PI;
      d.setTransform(k * Math.cos(a), k * Math.sin(a), -k * Math.sin(a), k * Math.cos(a), cote / 2, cote / 2);
      dessinerTroupeau(d, nom, pose, { ...env, pxParM: k }, { graine, robe });
      if (this.points > POINTS_MAX) { this.grandes.clear(); this.points = 0; }
      this.points += cote * cote;
      this.grandes.set(cle, c);
    }
    ctx.save();
    ctx.rotate(-(huitieme / ANGLES) * 2 * Math.PI);
    ctx.drawImage(c, -cote / 2 / k, -cote / 2 / k, cote / k, cote / k);
    ctx.restore();
  }

  private avancer(cle: string, marche: Marche, g: number, r: Region, abris: readonly ExterieurPose[], rampe: Vec | undefined, mere: Marcheuse | undefined, nuit: boolean, malade: boolean, temps: number, appel?: Vec): Marcheuse {
    let b = this.toutes.get(cle);
    const [allure, cycle] = marche.allure;
    const { ecart, obstacles, voisines, cede } = marche;
    const gene = cede && !appel && b && !b.vers && Math.hypot(b.x - cede.x, b.y - cede.y) < 1.9;
    if (!b || Math.abs(temps - b.vue) > 5) {
      // On arrive sur cet enclos : chacune est déjà quelque part, ou déjà couchée.
      const p = mere ? this.pres(r, abris, mere, g, ecart ? 1.3 : 0.45) : this.ailleurs(r, abris, g, 0, undefined, ecart, obstacles, voisines?.()) ?? { x: r.milieux[0]!.x, y: r.milieux[0]!.y };
      b = { ...p, angle: hacher(g, 3) * 6.28, de: p, depart: temps, repos: temps + 4 * hacher(g, 4), phase: 0, dedans: nuit && !!rampe, vue: temps, tour: 0 };
      this.toutes.set(cle, b);
    }
    b.vue = temps;
    if (b.dedans) {
      if (nuit && rampe) return b;
      const q = rampe ?? b;
      Object.assign(b, { dedans: false, x: q.x, y: q.y, de: q, vers: undefined, repos: temps + 1.5 * hacher(g, 5) });
    }
    // Celle que l'on trait ou que l'on tond vient, et ne bouge plus.
    if (appel && Math.hypot(b.x - appel.x, b.y - appel.y) > 0.3 && (!b.vers || b.vers !== appel)) return Object.assign(b, { de: { x: b.x, y: b.y }, vers: appel, depart: temps, phase: 0, angle: Math.atan2(appel.y - b.y, appel.x - b.x) });
    if (appel && !b.vers) return b;
    if (b.vers) {
      const l = Math.hypot(b.vers.x - b.de.x, b.vers.y - b.de.y);
      const fait = (temps - b.depart) * allure * (nuit ? 1.3 : 1);
      if (fait >= l || l < 0.05) {
        const arrivee = b.vers;
        if (nuit && rampe && Math.hypot(arrivee.x - rampe.x, arrivee.y - rampe.y) < 0.4) Object.assign(b, { dedans: true });
        Object.assign(b, { x: arrivee.x, y: arrivee.y, vers: undefined, repos: temps + (malade ? 25 : ecart ? 9 : 2.5) + (ecart ? 22 : 6) * hacher(g, b.tour, 6) });
      } else {
        const t = fait / l;
        Object.assign(b, { x: b.de.x + (b.vers.x - b.de.x) * t, y: b.de.y + (b.vers.y - b.de.y) * t, phase: fait / cycle });
      }
      return b;
    }
    const loin = mere ? Math.hypot(mere.x - b.x, mere.y - b.y) : 0;
    if (!gene && temps < b.repos && !(loin > (ecart ? 3 : 0.9)) && !(nuit && rampe)) return b;
    // Sans toit, elles se couchent là où elles sont.
    if (nuit && !rampe) return b;
    b.tour++;
    const but = nuit && rampe ? rampe : mere ? this.pres(r, abris, mere, g + b.tour, ecart ? 1.5 : 0.5) : this.ailleurs(r, abris, g, b.tour, b, ecart, obstacles, cede ? [...voisines!(), { ...cede, r: 1.6 }] : voisines?.());
    if (!but) { b.repos = temps + 3; return b; }
    Object.assign(b, { de: { x: b.x, y: b.y }, vers: but, depart: temps, phase: 0, angle: Math.atan2(but.y - b.y, but.x - b.x) });
    return b;
  }
  /** Une case de l'enclos où aller tout droit, sans couper la clôture ni traverser le poulailler. */
  private ailleurs(r: Region, abris: readonly ExterieurPose[], g: number, tour: number, de?: Vec, ecart = 0.22, obstacles: readonly (Vec & { r: number })[] = [], voisines: readonly (Vec & { r: number })[] = []): Vec | null {
    const autour = [[0, 0], [ecart, 0], [-ecart, 0], [0, ecart], [0, -ecart]] as const;
    for (let essai = 0; essai < 8; essai++) {
      const c = r.milieux[Math.floor(hacher(g, tour, essai, 7) * r.milieux.length)]!;
      const p = { x: c.x + (hacher(g, tour, essai, 8) - 0.5) * 0.4, y: c.y + (hacher(g, tour, essai, 9) - 0.5) * 0.4 };
      const o = de ?? p;
      const l = Math.hypot(p.x - o.x, p.y - o.y);
      // De petits trajets : elles grattent ici, puis un peu plus loin.
      const k = l > 4 ? Math.min(1, ((ecart > 0.22 ? 2 : 1.2) + (ecart > 0.22 ? 5 : 2.8) * hacher(g, tour, essai, 10)) / l) : 1;
      const but = { x: o.x + (p.x - o.x) * k, y: o.y + (p.y - o.y) * k };
      // Les derniers essais ne sont plus si difficiles : une cour pleine reste une cour vivante.
      if (essai < 6 && voisines.some((o) => Math.hypot(but.x - o.x, but.y - o.y) < o.r + ecart)) continue;
      const n = Math.max(1, Math.ceil((l * k) / 0.35));
      let libre = true;
      for (let i = 1; i <= n && libre; i++) {
        const q = { x: o.x + ((but.x - o.x) * i) / n, y: o.y + ((but.y - o.y) * i) / n };
        libre = autour.every(([dx, dy]) => dansLaRegion(r, { x: q.x + dx, y: q.y + dy })) && !abris.some((a) => dessous(a, q)) && obstacles.every((o) => { const d = Math.hypot(q.x - o.x, q.y - o.y); return d > o.r + ecart || (de !== undefined && d > Math.hypot(de.x - o.x, de.y - o.y)); });
      }
      if (libre) return but;
    }
    return null;
  }
  /** Tout contre sa mère, mais du bon côté de la clôture. */
  private pres(r: Region, abris: readonly ExterieurPose[], m: Vec, g: number, rayon: number): Vec {
    for (let k = 0; k < 6; k++) {
      const [a, l] = [hacher(g, 21, k) * 6.28, rayon * (0.5 + 0.5 * hacher(g, 22, k))];
      const p = { x: m.x + Math.cos(a) * l, y: m.y + Math.sin(a) * l };
      if (dansLaRegion(r, p) && !abris.some((x) => dessous(x, p))) return p;
    }
    return { x: m.x, y: m.y };
  }
  private attitude(b: Marcheuse, nom: Volaille, g: number, temps: number, nuit: boolean, malade: boolean): PoseAnimal {
    // Quatre pas par cycle suffisent à cette taille : entre deux, rien n'est à repeindre.
    if (b.vers) return { ...POSE_REPOS, t: temps, marche: 1, phase: Math.floor(b.phase * 4) / 4 };
    if (nuit || malade) return { ...POSE_REPOS, t: temps };
    // Un coup de bec, un regard autour, un coup de bec.
    const u = (temps * 0.9 + g * 0.37) % 4;
    const picore = nom === 'oie' || nom === 'oison' ? u < 2.4 : u < 1 || (u > 1.6 && u < 2.6);
    return { ...POSE_REPOS, t: temps, broute: picore ? 1 : 0, regard: picore ? 0 : 0.6 * Math.sign(Math.sin(temps * 0.7 + g)) };
  }
  /** Sur son perchoir, ou au nid : toit ouvert seulement. */
  private perchee(cle: string, nom: Volaille, g: number, a: ExterieurPose, i: number, temps: number): Bete {
    const nid = i === 7;
    const p = nid ? NIDS[1]! : { x: PERCHOIRS[i % 2]!, y: -0.45 + 0.3 * Math.floor(i / 2) + 0.06 * hacher(g, 12) };
    const q = dansLeMonde(a, p);
    return { ...this.figure(cle, nom, g, { x: q.x, y: q.y, angle: a.angle + (nid ? 0.2 : Math.PI / 2 + (hacher(g, 13) < 0.3 ? Math.PI : 0)) }, { ...POSE_REPOS, t: temps }), couche: 'air' };
  }
  private figure(cle: string, nom: Volaille, graine: number, ou: { x: number; y: number; angle: number }, pose: PoseAnimal): Bete {
    const f = FICHES_VOLAILLES[nom];
    const robe = robeDe(nom, graine);
    return { cle: `volaille/${cle}`, ou: { x: ou.x, y: ou.y, angle: ou.angle, pose }, longueur: Math.max(f.longueur, 0.2), hauteur: f.hauteur, couche: 'sol', marcheur: true, petite: true, peindre: (ctx, p, env) => this.peindre(ctx, nom, robe, p, env) };
  }
  /**
   * Une volaille, c'est une centaine de plumes : la même attitude, la même robe et la même lumière ne se peignent qu'une fois, puis se recopient. La lumière
   * suit l'angle à un huitième de tour près.
   */
  private peindre(ctx: CanvasRenderingContext2D, nom: Volaille, robe: string, p: PoseAnimal, env: Env): void {
    const m = ctx.getTransform();
    const k = Math.hypot(m.a, m.b);
    const angle = Math.atan2(m.b, m.a);
    const huitieme = (Math.round((angle / (2 * Math.PI)) * ANGLES) + ANGLES) % ANGLES;
    const pose: PoseAnimal = { ...POSE_REPOS, marche: p.marche > 0.5 ? 1 : 0, phase: p.marche > 0.5 ? Math.floor((((p.phase % 1) + 1) % 1) * 4) / 4 : 0, broute: p.broute > 0.5 ? 1 : 0, regard: Math.round(p.regard * 2) / 2 };
    const demi = FICHES_VOLAILLES[nom].longueur * 0.8;
    const cote = Math.max(4, Math.ceil(demi * 2 * k));
    const cle = `${nom}|${robe}|${huitieme}|${cote}|${pose.marche}${pose.phase}|${pose.broute}|${pose.regard}`;
    let c = this.images.get(cle);
    if (!c) {
      c = creerCanevas(cote, cote) as HTMLCanvasElement;
      const d = c.getContext('2d')!;
      const a = (huitieme / ANGLES) * 2 * Math.PI;
      d.setTransform(k * Math.cos(a), k * Math.sin(a), -k * Math.sin(a), k * Math.cos(a), cote / 2, cote / 2);
      dessinerVolaille(d, nom, pose, { ...env, pxParM: k }, { graine: 7, robe });
      if (this.images.size > 600) this.images.clear();
      this.images.set(cle, c);
    }
    ctx.save();
    ctx.rotate(-(huitieme / ANGLES) * 2 * Math.PI);
    ctx.drawImage(c, -cote / 2 / k, -cote / 2 / k, cote / k, cote / k);
    ctx.restore();
  }
}
const dansLeMonde = (a: ExterieurPose, p: Vec): Vec => { const v = tourner(p, a.angle); return { x: a.x + v.x, y: a.y + v.y }; };
/** Sous le poulailler ou son pondoir ? */
function dessous(a: ExterieurPose, p: Vec): boolean {
  const q = tourner({ x: p.x - a.x, y: p.y - a.y }, -a.angle);
  return q.x > -1.65 && q.x < 1.3 && q.y > -1.05 && q.y < 1.05;
}
