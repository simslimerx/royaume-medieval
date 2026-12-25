import { besoinsActifs, champs, chantiers, etapeMaison, feuilles, feux, pillages, recolteActive } from '../../simulation';
import { COTE_CARREAU, type FeuilletAffiche, carreauxDuChamp, etatDuChamp, paliersDeTas, quantiteDuPalier } from '../../rendu/chantiers';
import { graineTexte } from '../../rendu/alea';
import type { Vec } from '../../rendu/contrat';
import type { Boite } from '../../rendu/formes';
import type { EtatJeu } from '../contrat';
import { type ChargeVue, chargeDe } from './caravane';
import { type DessinChantier, type Pose, poseCarreau, posePieces, poseRecolte } from './sujets';

/**
 * Ce que la simulation bâtit, cultive et chauffe : maisons, meubles et objets en chantier, feux, champs, oiseaux pillards. Lu
 * quelques fois par seconde au plus, et seulement si quelque chose y a changé ; le moteur en fait des poses comme les autres.
 */

/** Crans de chaque étape d'un chantier : entre deux, rien à repeindre. */
const CRANS = 12;
/** Entre deux lectures (ms). */
const CADENCE = { chantiers: 400, champs: 300 } as const;

/** Un cran commencé se voit déjà, un cran qui n'est pas fini n'a pas l'air de l'être. */
export const cranDe = (v: number, n = CRANS): number => (v <= 0.0005 ? 0 : v >= 0.9995 ? 1 : Math.max(1, Math.min(n - 1, Math.round(v * n))) / n);

export interface MaisonEnChantier {
  dessin: DessinChantier;
  /** Son toit cache l'intérieur : il s'ouvre et se ferme comme celui d'une maison finie. */
  couverte: boolean;
}
export interface ObjetEnChantier {
  /** 0..1, par crans. */
  part: number;
  /** Fini, il attend d'être porté à sa place. */
  pret: boolean;
  x: number;
  y: number;
}
/** Une chose posée par la simulation, avec la place qu'elle prend. */
export interface Placee {
  pose: Pose;
  place: Boite;
}
export interface Bande {
  id: string;
  ou: readonly Vec[];
  quoi: 'semis' | 'mure';
  /** Secondes de jeu à l'écran où ils sont arrivés, puis partis. */
  arrive: number;
  parti: number | null;
  /** Quelqu'un les a fait fuir : quand pour la dernière fois, et depuis quand. */
  effroi?: number;
  debutEffroi?: number;
}

const carre = (p: Vec, r: number): Boite => ({ x0: p.x - r, y0: p.y - r, x1: p.x + r, y1: p.y + r });

export class Vie {
  maisons: ReadonlyMap<string, MaisonEnChantier> = new Map();
  /** Meubles et objets qui ne sont pas encore à leur place, par identifiant. */
  objets: ReadonlyMap<string, ObjetEnChantier> = new Map();
  /** Matériaux apportés, établi. */
  abords: readonly Placee[] = [];
  /** Feux éteints. Un feu qui n'y est pas brûle, comme dans l'Atelier. */
  eteints: ReadonlyMap<string, 'garni' | 'vide'> = new Map();
  cleEteints = '';
  /** Feuilles clouées sur chaque babillard qui en porte. */
  feuilles: ReadonlyMap<string, readonly FeuilletAffiche[]> = new Map();
  /** Le chariot du départ, et ce qu'il porte encore. */
  caravane: ChargeVue | null = null;
  carreaux: readonly Placee[] = [];
  bandes: Bande[] = [];

  private luA = { chantiers: -Infinity, champs: -Infinity };
  private lu: { simulation: unknown; exterieurs: unknown; parcelles: unknown; saison: string } = { simulation: null, exterieurs: null, parcelles: null, saison: '' };
  private places = new Map<string, { cle: string; zone: Boite }>();
  private posesCarreaux = new Map<string, Placee>();

  /** Relit ce qui a changé ; rend les places où le dessin n'est plus le même. */
  suivre(etat: EtatJeu, t: number, temps: number): Boite[] {
    const { simulation: sim } = etat;
    if (!sim || !etat.carte || !recolteActive(etat)) {
      if (!this.places.size) return [];
      Object.assign(this, { maisons: new Map(), objets: new Map(), abords: [], eteints: new Map(), cleEteints: '', feuilles: new Map(), caravane: null, carreaux: [], bandes: [] });
      return this.changer(new Map());
    }
    const zones: Boite[] = [];
    const nouvelles = new Map(this.places);
    let relu = false;
    // Enlever la charrette ou pousser un objet, temps arrêté, ne touche pas à la simulation.
    if ((sim !== this.lu.simulation || etat.exterieurs !== this.lu.exterieurs) && t - this.luA.chantiers >= CADENCE.chantiers) {
      this.lu.simulation = sim;
      this.lu.exterieurs = etat.exterieurs;
      this.luA.chantiers = t;
      relu = true;
      for (const id of nouvelles.keys()) if (!id.startsWith('c:')) nouvelles.delete(id);
      this.lireChantiers(etat, nouvelles);
      this.lirePillages(etat, temps);
    }
    if (sim.parcelles !== this.lu.parcelles && t - this.luA.champs >= CADENCE.champs) {
      this.lu.parcelles = sim.parcelles;
      this.luA.champs = t;
      relu = true;
      for (const id of nouvelles.keys()) if (id.startsWith('c:')) nouvelles.delete(id);
      this.lireChamps(etat, nouvelles);
    }
    if (relu) zones.push(...this.changer(nouvelles));
    return zones;
  }

  private lireChantiers(etat: EtatJeu, places: Map<string, { cle: string; zone: Boite }>): void {
    const maisons = new Map<string, MaisonEnChantier>();
    const objets = new Map<string, ObjetEnChantier>();
    const abords: Placee[] = [];
    const poser = (pose: Pose, r: number): void => {
      abords.push({ pose, place: carre(pose, r) });
      places.set(pose.id, { cle: pose.cle, zone: carre(pose, r) });
    };
    const base = { modele: 0, angle: 0, echelle: 1, vers: 0, part: 0, fin: 0 };
    for (const c of chantiers(etat)) {
      if (c.genre === 'maison') {
        const e = etapeMaison(etat, c.id);
        const plan = etat.maisons.find((m) => m.id === c.id);
        if (!e || !plan || e.finie || e.transforme) continue;
        const dessin = Object.fromEntries(Object.entries(e.dessin).map(([k, v]) => [k, cranDe(v)])) as unknown as DessinChantier;
        maisons.set(c.id, { dessin, couverte: e.dessin.toit >= 0.9995 });
        const r = Math.max(3, ...plan.pieces.flatMap((p) => p.contour.map((q) => Math.hypot(q.x, q.y)))) + 5;
        places.set(`h:${c.id}`, { cle: Object.values(dessin).join(), zone: carre(plan, r) });
      } else if (c.genre === 'meuble' || c.genre === 'exterieur') {
        // Le lit de la caravane arrive tout monté : jusqu'à ce qu'on le pose, c'est sur le chariot qu'on le voit.
        const enCaravane = !!etat.simulation?.caravane?.lits.includes(c.id);
        const pret = c.etape === 'pose' && !enCaravane;
        const part = pret ? 1 : cranDe(c.avancement, 8);
        objets.set(c.id, { part, pret, x: c.x, y: c.y });
        const e = etat.exterieurs.find((q) => q.id === c.id);
        const m = etat.meubles.find((q) => q.id === c.id);
        const ici = e ?? { x: c.x, y: c.y };
        places.set(`o:${c.id}`, { cle: `${part}|${pret}`, zone: carre(ici, 4) });
        // Un meuble se fabrique à l'établi, près du bois, tant qu'il n'est pas fini.
        if (m && !pret && !enCaravane && c.avancement > 0) poser(poseRecolte(`b:${c.id}`, c, { ...base, quoi: 'etabli', type: '', graine: graineTexte(c.id) % 7 }), 2);
      } else continue;
      // Ce qu'on a vraiment apporté, en petits tas autour du point de dépôt.
      c.materiaux.filter((q) => q.apporte > 0).forEach((q, i) => {
        // Une maison les reçoit devant son mur, côte à côte ; un objet, tout autour.
        const plan = c.genre === 'maison' ? etat.maisons.find((m) => m.id === c.id) : undefined;
        const vers = plan ? Math.atan2(c.y - plan.y, c.x - plan.x) : 0;
        const [a, d] = [0.7 + i * 1.9, 1.3 + i * 0.3];
        const rang = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 1.8;
        const ou = plan ? { x: c.x + Math.cos(vers) * 1.6 - Math.sin(vers) * rang, y: c.y + Math.sin(vers) * 1.6 + Math.cos(vers) * rang } : { x: c.x + Math.cos(a) * d, y: c.y + Math.sin(a) * d };
        poser(poseRecolte(`a:${c.id}/${q.ressource}`, ou, { ...base, quoi: 'tas', type: q.ressource, graine: graineTexte(c.id + q.ressource) % 7, part: quantiteDuPalier(q.ressource, paliersDeTas(q.ressource, q.apporte)) }), 2.5);
      });
    }
    const eteints = new Map<string, 'garni' | 'vide'>();
    if (besoinsActifs(etat)) for (const f of feux(etat)) {
      if (f.etat !== 'allume') eteints.set(f.objetId, f.etat);
      const m = etat.meubles.find((q) => q.id === f.objetId);
      const h = m && etat.maisons.find((q) => q.id === m.maisonId);
      // Un feu change la clarté de toute sa maison ; ses blocs hors de l'écran seront refaits en y revenant.
      if (m) places.set(`f:${f.objetId}`, { cle: f.etat, zone: carre(h ?? m, h ? 12 : 3) });
    }
    const caravane = chargeDe(etat);
    if (caravane?.objetId !== undefined) places.set(`o:${caravane.objetId}`, { cle: caravane.charge, zone: carre(caravane, 4.5) });
    else if (caravane) poser(posePieces(caravane, caravane.charge), 3);
    const panneaux = new Map<string, readonly FeuilletAffiche[]>();
    if (etat.simulation?.avis?.length) for (const e of etat.exterieurs) {
      const l = e.type === 'babillard' ? feuilles(etat, e.id) : [];
      if (!l.length) continue;
      panneaux.set(e.id, l);
      places.set(`v:${e.id}`, { cle: JSON.stringify(l), zone: carre(e, 3) });
    }
    Object.assign(this, { feuilles: panneaux, caravane, maisons, objets, abords, eteints, cleEteints: [...eteints].map(([id, e]) => id + e).join() });
  }

  private lireChamps(etat: EtatJeu, places: Map<string, { cle: string; zone: Boite }>): void {
    const poses = new Map<string, Placee>();
    for (const c of champs(etat)) {
      // Un potager posé se dessine lui-même.
      if (!c.cases.length) continue;
      const graine = graineTexte(c.id) % 9973;
      const neuf = c.phase === 'friche' && c.friche?.de === 'neuf';
      for (const q of carreauxDuChamp(c.cases, etatDuChamp(c, c.friche), graine)) {
        const nom = q.cle.slice(0, q.cle.indexOf('|'));
        const [i, j] = nom.split(',').map(Number) as [number, number];
        const id = `c:${c.id}/${nom}`;
        const cle = neuf ? `${q.cle}|b` : q.cle;
        const avant = this.posesCarreaux.get(id);
        const p = avant && avant.pose.cle === `c|${cle}` ? avant : { place: q.boite, pose: poseCarreau(id, cle, q.sujet, { x: i * COTE_CARREAU, y: j * COTE_CARREAU }, q.boite, neuf ? c.cases : undefined) };
        poses.set(id, p);
        places.set(id, { cle, zone: { x0: q.boite.x0 - 2, y0: q.boite.y0 - 2, x1: q.boite.x1 + 2, y1: q.boite.y1 + 2 } });
      }
    }
    this.posesCarreaux = poses;
    this.carreaux = [...poses.values()];
  }

  private lirePillages(etat: EtatJeu, temps: number): void {
    const la = pillages(etat).filter((p) => p.present);
    for (const p of la) {
      const b = this.bandes.find((q) => q.id === p.parcelleId && q.parti === null);
      if (b) Object.assign(b, { ou: p.ou, quoi: p.quoi });
      else this.bandes.push({ id: p.parcelleId, ou: p.ou, quoi: p.quoi, arrive: temps, parti: null });
    }
    for (const b of this.bandes) if (b.parti === null && !la.some((p) => p.parcelleId === b.id)) b.parti = temps;
    this.bandes = this.bandes.filter((b) => b.parti === null || temps - b.parti < DUREE_VOL + 0.5);
  }

  private changer(places: Map<string, { cle: string; zone: Boite }>): Boite[] {
    const zones: Boite[] = [];
    for (const [id, q] of places) if (this.places.get(id)?.cle !== q.cle) zones.push(q.zone);
    for (const [id, q] of this.places) if (!places.has(id)) zones.push(q.zone);
    this.places = places;
    return zones;
  }
}

/** Secondes pour se poser, ou s'envoler. */
export const DUREE_VOL = 2.2;
