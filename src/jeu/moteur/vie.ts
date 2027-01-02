import type { Ennui } from '../../rendu/maison/ennuis';
import { COULEURS as COULEURS_FAMILLES } from '../../simulation/donnees/familles';
import { TEINTES } from '../../simulation/donnees/lignee';
import { estCouverte } from '../../simulation/bati';
import { aDesCases } from '../../simulation/stocks';
import { estDeFamille } from '../../simulation/familles-union';
import { type PlanMaison, placerOuvertures, segmentsMur } from '../../modele/plan';
import { boiteMaison } from '../../modele/etat';
import { TOIT } from '../../simulation/donnees/village';
import { etatDeMaison, lireRuines, lireRang, lireRangEnChantier, ateliersDesFamilles, planchesDeVente, ETAPES_CHANTIER, etatLaissee, occupants, etapeDeLeurMaison, foyersDesFamilles, tentesDesFamilles, ATELIERS, lireElevage, aReparer, appuisDuChantier, besoinsActifs, champs, chantiers, collets, degats, depotsDuChantier, etatCloture, etatToit, feuDeToit, etapeMaison, feuilles, feux, lireFours, pillages, recolteActive, scenesDeChasse } from '../../simulation';
import { type AvancementMaison, COTE_CARREAU, ETATS_COLLET, type FeuilletAffiche, carreauxDuChamp, etatDuChamp, paliersDeTas, quantiteDuPalier } from '../../rendu/chantiers';
import { carreauxDuPre } from '../../rendu/elevage/pre';
import { climatDe, poseMonde } from '../../modele';
import { cleDuToit } from '../../rendu/maison';
import { parIdentifiant } from '../../modele/index-spatial';
import { palierUsure } from '../../rendu/exterieur';
import { ETATS_ATELIERS } from '../../rendu/mobilier';
import { graineTexte } from '../../rendu/alea';
import type { Vec } from '../../rendu/contrat';
import type { Boite } from '../../rendu/formes';
import type { EtatJeu } from '../contrat';
import { ombresDesAppuis } from './appuis';
import { faconDe } from './facons';
import type { Figure } from './foule';
import { type ChargeVue, chargeDe } from './caravane';
import { type DessinChantier, type Ouvrage, type Pose, type ToitUse, type TraceAbimee, type Travaux, poseCarreau, posePre, posePieces, cleOuvrage, poseRecolte } from './sujets';

/**
 * Ce que la simulation bâtit, cultive et chauffe : maisons, meubles et objets en chantier, feux, champs, oiseaux pillards. Lu
 * quelques fois par seconde au plus, et seulement si quelque chose y a changé ; le moteur en fait des poses comme les autres.
 */

/** Crans de chaque étape d'un chantier : entre deux, rien à repeindre. */
const CRANS = 12;
/** Usure donnée au dessin pour chacun des paliers de `palierUsure`. */
const USURES = [0, 0.4, 0.6, 0.9] as const;
/** Jours pendant lesquels la partie refaite d'un toit tranche encore sur le reste, puis s'y fond. */
const FONDRE = 4;
/** Entre deux lectures (ms). */
const CADENCE = { chantiers: 400, champs: 300, pres: 600 } as const;

/** Un cran commencé se voit déjà, un cran qui n'est pas fini n'a pas l'air de l'être. */
export const cranDe = (v: number, n = CRANS): number => (v <= 0.0005 ? 0 : v >= 0.9995 ? 1 : Math.max(1, Math.min(n - 1, Math.round(v * n))) / n);

/** Rangements dont le dessin sait montrer le chantier, comme les ateliers. */
const BATIS_A_VUE: ReadonlySet<string> = new Set([...Object.keys(ETATS_ATELIERS), 'parc_minerai', 'appentis_charbon', 'aire_depot', 'aire_couverte', 'depot_bois', 'depot_pierre', 'depot_marbre']);
/** Part de la cuisson où le métal coule dans la rigole : la fin. */
const COULEE = 0.88;
/** Ce que l'on voit d'un atelier, d'après sa vue dans les règles. */
export function ouvrageDe(f: { type: string; etat: string; fournee?: { recette?: string; etape: string; avancement: number; matieres: readonly { dedans: number; voulu: number }[]; combustible?: { dedans: number; voulu: number }; sort: { ressource: string } } }): Ouvrage {
  const { fournee: q } = f;
  if (!q) return { atelier: 'vide' };
  const contenu = q.sort.ressource;
  const a = Math.max(0, Math.min(1, q.avancement));
  // Sous une serre : jeunes pousses dès le semis, plantes fournies à la fin ; chauffée, elle luit la nuit. Vide ou pas encore semée, la terre nue.
  if (f.type.endsWith('_serre')) return { atelier: q.etape as 'charger' | 'cuire' | 'prete', avance: q.etape === 'cuire' ? cranDe(a, 4) : q.etape === 'prete' ? 1 - Math.floor(a * 8) / 8 : 1, contenu: q.etape === 'cuire' && q.recette?.endsWith('_feu') ? 'feu' : contenu };
  if (q.etape === 'cuire') return { atelier: a >= COULEE && f.type.includes('four') ? 'coulee' : 'cuire', contenu };
  if (q.etape === 'prete') return { atelier: 'prete', avance: 1 - Math.floor(a * 8) / 8, contenu };
  // Tout est apporté : on empile, on couvre. Avant cela, `avancement` dit la part apportée.
  const pleine = [...q.matieres, ...(q.combustible ? [q.combustible] : [])].every((m) => m.dedans >= m.voulu - 1e-6);
  if (f.type !== 'meule_charbon') return { atelier: 'charger', avance: pleine ? 1 : cranDe(a, 8), contenu };
  return pleine && a >= 0.75 ? { atelier: 'couverte' } : { atelier: 'charger', avance: pleine ? (a >= 0.35 ? 1 : 0.75) : cranDe(a * 0.75, 8) };
}

export interface MaisonEnChantier {
  dessin: DessinChantier;
  /** Son toit cache l'intérieur : il s'ouvre et se ferme comme celui d'une maison finie. */
  couverte: boolean;
}
export interface Rallonge { plan: PlanMaison; debout: PlanMaison; dessin: DessinChantier }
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

/** Tous les pans et le faîtage posés : les derniers se font avec les portes et les fenêtres (`creerMaisonEnChantier`). */
export const toitFini = (d: AvancementMaison): boolean => d.toit >= 0.9995 && ((d.fenetres ?? d.ouvertures) >= 0.86 || d.sols > 0);
/** Un mur là où rien ne tient debout : sinon, l'ancienne maison cache tout ce que l'on y change. */
const aDesMursNeufs = ({ plan, debout }: { plan: PlanMaison; debout: PlanMaison }): boolean => {
  const vieux = segmentsMur(debout);
  const l = (p: Vec, q: Vec): number => Math.hypot(p.x - q.x, p.y - q.y);
  return segmentsMur(plan).some((s) => { const p = { x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2 }; return s.type !== 'libre' && !vieux.some(({ a, b }) => l(a, p) + l(p, b) - l(a, b) < 0.02); });
};
const large = (b: Boite): Boite => ({ x0: b.x0 - 5, y0: b.y0 - 5, x1: b.x1 + 5, y1: b.y1 + 5 });
const carre = (p: Vec, r: number): Boite => ({ x0: p.x - r, y0: p.y - r, x1: p.x + r, y1: p.y + r });

/** Ses petits ennuis, et l'âge de ses murs, pour le dessin ; undefined : rien, comme neufs. */
const ennuisDe = (etat: EtatJeu, id: string): readonly Ennui[] | undefined => { const l = (etat.simulation?.demeures?.incidents?.liste ?? []).flatMap((x) => (x.maisonId === id && x.quoi !== 'eau' ? [x.quoi] : [])); return l.length ? l : undefined; };
const mursUses = (etat: EtatJeu, id: string): 1 | 2 | 3 | undefined => (etat.simulation?.demeures?.soins.length ? ({ neuve: undefined, patinee: 1, usee: 2, delabree: 3, ruine: 3 } as const)[etatDeMaison(etat, id)] : undefined);
export class Vie {
  maisons: ReadonlyMap<string, MaisonEnChantier> = new Map();
  /** Ce qu'on ajoute à une maison qui tient debout : elle se dessine entière, et la rallonge à côté, en chantier. */
  rallonges: ReadonlyMap<string, Rallonge> = new Map();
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
  /** Meules, fours et puits de fortune, et ce que l'on bâtit à vue : où ils en sont. Vide tant que ces réglages sont éteints. */
  ouvrages: ReadonlyMap<string, Ouvrage> = new Map();
  /** Casiers d'une maison que l'on améliore. */
  travaux: ReadonlyMap<string, Travaux> = new Map();
  /** Clôtures vieillies ou en partie couchées, épouvantails renversés, et le petit feu d'un toit. */
  clotures: ReadonlyMap<string, TraceAbimee> = new Map();
  couches: ReadonlySet<string> = new Set();
  feu: { maisonId: string; force: number } | null = null;
  /** Toits qui ne sont plus neufs, par maison. */
  toits: ReadonlyMap<string, ToitUse> = new Map();
  /** Les meubles abîmés : ceux d'une maison délabrée. */
  abimes: ReadonlySet<string> = new Set();
  /** L'ombre des échelles des maisons qu'on bâtit. */
  appuis: readonly Figure[] = [];
  carreaux: readonly Placee[] = [];
  /** Les prés à foin, par carreaux aussi. */
  pres: readonly Placee[] = [];
  private posesPres = new Map<string, Placee>();
  bandes: Bande[] = [];

  /** Toits qu'on a vu abîmés, puis refaits : la simulation, elle, a déjà oublié. */
  private readonly refaits = new Map<string, { toit: ToitUse; jour: number }>();
  private luA = { chantiers: -Infinity, champs: -Infinity, pres: -Infinity };
  private lu: { simulation: unknown; maisons?: unknown; exterieurs: unknown; parcelles: unknown; pres: unknown; saison: string } = { simulation: null, exterieurs: null, parcelles: null, pres: undefined, saison: '' };
  private places = new Map<string, { cle: string; zone: Boite }>();
  private posesCarreaux = new Map<string, Placee>();

  /** Relit ce qui a changé ; rend les places où le dessin n'est plus le même. */
  suivre(etat: EtatJeu, t: number, temps: number): Boite[] {
    const { simulation: sim } = etat;
    if (!sim || !etat.carte || !recolteActive(etat)) {
      if (!this.places.size) return [];
      Object.assign(this, { maisons: new Map(), rallonges: new Map(), ouvrages: new Map(), travaux: new Map(), appuis: [], objets: new Map(), abords: [], eteints: new Map(), cleEteints: '', feuilles: new Map(), toits: new Map(), clotures: new Map(), couches: new Set(), feu: null, caravane: null, carreaux: [], pres: [], bandes: [] });
      return this.changer(new Map());
    }
    const zones: Boite[] = [];
    const nouvelles = new Map(this.places);
    let relu = false;
    // Enlever la charrette ou pousser un objet, temps arrêté, ne touche pas à la simulation.
    if ((sim !== this.lu.simulation || etat.maisons !== this.lu.maisons || etat.exterieurs !== this.lu.exterieurs) && t - this.luA.chantiers >= CADENCE.chantiers) {
      this.lu.simulation = sim;
      this.lu.maisons = etat.maisons;
      this.lu.exterieurs = etat.exterieurs;
      this.luA.chantiers = t;
      relu = true;
      for (const id of nouvelles.keys()) if (!id.startsWith('c:') && !id.startsWith('y:')) nouvelles.delete(id);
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
    // À chaque heure de jeu, et case après case pendant qu'on y travaille.
    if ((sim.elevage?.pres !== this.lu.pres || this.pres.length > 0) && t - this.luA.pres >= CADENCE.pres) {
      this.lu.pres = sim.elevage?.pres;
      this.luA.pres = t;
      relu = true;
      for (const id of nouvelles.keys()) if (id.startsWith('y:')) nouvelles.delete(id);
      this.lirePres(etat, nouvelles);
    }
    if (relu) zones.push(...this.changer(nouvelles));
    return zones;
  }

  private lireChantiers(etat: EtatJeu, places: Map<string, { cle: string; zone: Boite }>): void {
    const maisons = new Map<string, MaisonEnChantier>();
    const rallonges = new Map<string, Rallonge>();
    const objets = new Map<string, ObjetEnChantier>();
    const abords: Placee[] = [];
    const ouvrages = new Map<string, Ouvrage>();
    const travaux = new Map<string, Travaux>();
    for (const f of lireFours(etat)?.fours ?? []) if (f.bati && !ATELIERS[f.type].dedans) ouvrages.set(f.objetId, ouvrageDe(f));
    // Chez les familles, un atelier où l'on travaille fume ou tourne ; sinon il attend, vide.
    for (const a of ateliersDesFamilles(etat)) if (a.dehors && a.au && a.type in ATELIERS) ouvrages.set(a.id, { atelier: 'cuire', contenu: a.type === 'four_potier' ? 'poterie' : 'pain' });
    const appuis: Figure[] = [];
    const poser = (pose: Pose, r: number): void => {
      abords.push({ pose, place: carre(pose, r) });
      places.set(pose.id, { cle: pose.cle, zone: carre(pose, r) });
    };
    const base = { modele: 0, angle: 0, echelle: 1, vers: 0, part: 0, fin: 0 };
    for (const c of chantiers(etat)) {
      let ouvree: { surPlace: boolean; sujet: Parameters<typeof poseRecolte>[2] } | null = null;
      if (c.genre === 'maison') {
        const e = etapeMaison(etat, c.id);
        const plan = e?.rallonge?.plan ?? etat.maisons.find((m) => m.id === c.id);
        if (!e || !plan || e.finie) continue;
        const dessin = Object.fromEntries(Object.entries(e.dessin).map(([k, v]) => [k, cranDe(v)])) as unknown as DessinChantier;
        if (e.rallonge && aDesMursNeufs(e.rallonge)) {
          rallonges.set(c.id, { ...e.rallonge, dessin });
          places.set(`x:${c.id}`, { cle: Object.values(dessin).join(), zone: large(boiteMaison(e.rallonge.plan)) });
        }
        if (!e.transforme) maisons.set(c.id, { dessin, couverte: toitFini(e.dessin) });
        // Aux mêmes étapes que `creerMaisonEnChantier`.
        const q = !e.transforme && e.dessin.murs > 0.38 && (e.dessin.fenetres ?? e.dessin.ouvertures) < 0.83 ? appuisDuChantier(etat, c.id) : null;
        if (q) appuis.push(...ombresDesAppuis(c.id, q));
        const r = Math.max(3, ...plan.pieces.flatMap((p) => p.contour.map((q) => Math.hypot(q.x, q.y)))) + 5;
        if (!e.transforme) places.set(`h:${c.id}`, { cle: Object.values(dessin).join(), zone: carre(plan, r) });
      } else if (c.genre === 'meuble' || c.genre === 'exterieur') {
        // Le lit de la caravane arrive tout monté : jusqu'à ce qu'on le pose, c'est sur le chariot qu'on le voit.
        const enCaravane = !!etat.simulation?.caravane?.lits.includes(c.id);
        const pret = c.etape === 'pose' && !enCaravane;
        const part = pret ? 1 : cranDe(c.avancement, 8);
        objets.set(c.id, { part, pret, x: c.x, y: c.y });
        const e = parIdentifiant(etat.exterieurs).get(c.id);
        const m = parIdentifiant(etat.meubles).get(c.id);
        const ici = e ?? { x: c.x, y: c.y };
        if (e && BATIS_A_VUE.has(e.type) && part > 0 && !pret) ouvrages.set(e.id, { atelier: 'chantier', avance: part });
        places.set(`o:${c.id}`, { cle: `${part}|${pret}`, zone: carre(ici, 4) });
        // Chaque chose se fabrique selon sa matière : à sa place si on la maçonne ou la creuse, sinon à côté, tant qu'elle n'est pas finie.
        const f = pret || enCaravane || c.avancement <= 0 || (e && (BATIS_A_VUE.has(e.type) || e.type === 'hutte_branches')) ? null : m ? faconDe('meuble', m.type) : e ? faconDe('exterieur', e.type) : null;
        const chose = f && (m ?? e!);
        if (f && chose) {
          const p = m ? poseMonde(etat, m) : e!;
          ouvree = { surPlace: f.surPlace, sujet: { ...base, quoi: 'facon', type: f.surPlace ? `${f.facon}/${m ? 'meuble' : 'exterieur'}/${chose.type}` : f.facon, modele: f.ton, graine: graineTexte(c.id) % 7, angle: f.surPlace ? p.angle : 0, part: f.facon === 'menuiserie' ? 1 : part } };
          if (ouvree.surPlace) poser(poseRecolte(`b:${c.id}`, p, ouvree.sujet), 3);
        }
      } else if (c.genre === 'amelioration' && aDesCases(c.type ?? '')) {
        // Un rangement à cases sert pendant qu'on l'améliore : le palier suivant monte sur lui.
        const part = cranDe(c.avancement, 8);
        const m = parIdentifiant(etat.meubles).get(c.id);
        // Une plus belle finition, pour le même meuble : rien n'y monte.
        if ((m ?? parIdentifiant(etat.exterieurs).get(c.id))?.type === c.type) continue;
        if (part > 0 && m) {
          travaux.set(c.id, { vers: c.type!, avance: part });
          places.set(`w:${c.id}`, { cle: `${c.type}${part}`, zone: carre(poseMonde(etat, m), 3) });
        } else if (part > 0) ouvrages.set(c.id, { atelier: 'ameliorer', avance: part, contenu: c.type! });
      } else continue;
      // Ce qu'on a vraiment apporté, en petits tas autour du point de dépôt.
      const apportes = c.materiaux.filter((q) => q.apporte > 0);
      // Une maison les reçoit devant son mur, côte à côte ; un objet, tout autour.
      const plan = c.genre === 'maison' ? rallonges.get(c.id)?.plan ?? etat.maisons.find((m) => m.id === c.id) : undefined;
      const vers = plan ? Math.atan2(c.y - plan.y, c.x - plan.x) : 0;
      const voulues = apportes.map((_, i) => {
        const [a, d] = [0.7 + i * 1.9, 1.3 + i * 0.3];
        const rang = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 1.8;
        return plan ? { x: c.x + Math.cos(vers) * 1.6 - Math.sin(vers) * rang, y: c.y + Math.sin(vers) * 1.6 + Math.cos(vers) * rang } : { x: c.x + Math.cos(a) * d, y: c.y + Math.sin(a) * d };
      });
      const etabli = ouvree && !ouvree.surPlace ? ouvree.sujet : null;
      if (!etabli && !voulues.length) continue;
      // Jamais sur un lit ni sur un mur : au plus près, là où il y a la place.
      const ou = [...depotsDuChantier(etat, c, etabli ? [{ x: c.x, y: c.y, large: true }, ...voulues] : voulues)];
      if (etabli) poser(poseRecolte(`b:${c.id}`, ou.shift()!, etabli), 2);
      apportes.forEach((q, i) => poser(poseRecolte(`a:${c.id}/${q.ressource}`, ou[i]!, { ...base, quoi: 'tas', type: q.ressource, graine: graineTexte(c.id + q.ressource) % 7, part: quantiteDuPalier(q.ressource, paliersDeTas(q.ressource, q.apporte)) }), 2.5));
    }
    this.lireFamilles(etat, maisons, places, poser);
    for (const [id, o] of ouvrages) {
      const e = parIdentifiant(etat.exterieurs).get(id);
      if (e) places.set(`w:${id}`, { cle: cleOuvrage(o), zone: carre(e, 5) });
    }
    const eteints = new Map<string, 'garni' | 'vide'>();
    if (besoinsActifs(etat)) for (const f of feux(etat)) {
      if (f.etat !== 'allume') eteints.set(f.objetId, f.etat);
      const m = parIdentifiant(etat.meubles).get(f.objetId);
      const h = m && (m.maisonId === null ? undefined : parIdentifiant(etat.maisons).get(m.maisonId));
      // Un feu change la clarté de toute sa maison ; ses blocs hors de l'écran seront refaits en y revenant.
      if (m) places.set(`f:${f.objetId}`, { cle: f.etat, zone: carre(h ?? m, h ? 12 : 3) });
    }
    // Leur feu, aux heures où quelqu'un s'en sert.
    for (const f of foyersDesFamilles(etat)) {
      if (!f.allume) eteints.set(f.id, 'garni');
      const m = parIdentifiant(etat.meubles).get(f.id);
      const h = m && m.maisonId !== null ? parIdentifiant(etat.maisons).get(m.maisonId) : undefined;
      if (h) places.set(`f:${f.id}`, { cle: String(f.allume), zone: carre(h, 12) });
    }
    for (const c of collets(etat)) poser(poseRecolte(`r:collet/${c.id}`, c, { ...base, quoi: 'collet', type: c.prise ?? '', modele: ETATS_COLLET.indexOf(c.etat), graine: graineTexte(c.id) % 97 }), 1.2);
    const chasse = scenesDeChasse(etat);
    for (const a of chasse?.affuts ?? []) poser(poseRecolte(`r:affut/${a.id}`, a, { ...base, quoi: 'affut', type: '', modele: 0, graine: graineTexte(a.id) % 7, vers: a.vers, part: a.part >= 1 ? 1 : cranDe(a.part, 8) }), 2);
    // Le filet, tendu à quelques pas devant celui qui guette ; rien tant qu'il est en chemin.
    for (const x of chasse?.sorties ?? []) if (x.moyen === 'filet' && x.surPlace) {
      const vers = Math.atan2(x.vers.y - x.y, x.vers.x - x.x);
      poser(poseRecolte(`r:filet/${x.id}`, { x: x.x + Math.cos(vers) * 3.2, y: x.y + Math.sin(vers) * 3.2 }, { ...base, quoi: 'filet', type: '', modele: 0, graine: graineTexte(x.id) % 7, vers }), 2);
    }
    for (const r of lireRuines(etat)) {
      const { x, y, angle, etages: _e, ...plan } = r.plan;
      const pts = plan.pieces.flatMap((p) => p.contour.map((q) => Math.hypot(q.x, q.y)));
      poser(poseRecolte(`ruine:${r.id}`, { x, y }, { ...base, quoi: 'ruine', type: JSON.stringify({ ...plan, x: 0, y: 0, angle: 0 }), graine: plan.graine, angle, modele: (r.hauts ? 1 : 0) + (r.meubles.length || Object.keys(r.reste).length ? 0 : 2), fin: r.friche }), Math.max(2, ...pts) + 2);
    }
    const caravane = chargeDe(etat);
    if (caravane?.objetId !== undefined) places.set(`o:${caravane.objetId}`, { cle: caravane.charge, zone: carre(caravane, 4.5) });
    else if (caravane) poser(posePieces(caravane, caravane.charge), 3);
    const toits = new Map<string, ToitUse>();
    const usee = !!etat.simulation?.usure;
    if (usee) {
      const jour = (etat.horloge.jour ?? 0) + etat.horloge.heure / 24;
      const travaux = etat.simulation!.taches.some((t) => t.genre === 'reparer') ? aReparer(etat) : [];
      for (const m of etat.maisons) {
        const u = etatToit(etat, m.id);
        if (!u) continue;
        const murs = mursUses(etat, m.id);
        const ennuis = ennuisDe(etat, m.id);
        const intact = u.palier === 'neuf' && !u.trous && !u.brule && !murs && !ennuis;
        const avant = this.toits.get(m.id);
        if (intact && avant && avant.frais === undefined && (avant.trous || avant.brule)) this.refaits.set(m.id, { toit: { palier: 'neuf', trous: avant.trous, ...(avant.brule && { brule: avant.brule }), reparation: 1 }, jour });
        const refait = intact ? this.refaits.get(m.id) : undefined;
        const frais = refait ? 1 - Math.floor(((jour - refait.jour) / FONDRE) * 8) / 8 : 0;
        if (!intact || frais <= 0 || frais > 1) this.refaits.delete(m.id);
        if (intact && !this.refaits.has(m.id)) continue;
        const part = travaux.find((r) => r.maisonId === m.id)?.avancement ?? 0;
        const toit: ToitUse = refait ? { ...refait.toit, frais } : { ...(murs && { murs }), ...(ennuis && { ennuis }), palier: u.palier, trous: Math.min(3, u.trous), ...(u.brule && { brule: true }), ...(part > 0 && { reparation: cranDe(part, 8) }) };
        toits.set(m.id, toit);
        places.set(`t:${m.id}`, { cle: cleDuToit(toit), zone: carre(m, Math.max(3, ...m.pieces.flatMap((p) => p.contour.map((q) => Math.hypot(q.x, q.y)))) + 2.5) });
      }
    }
    const delabrees = new Set([...toits].flatMap(([id, t]) => (t.murs === 3 ? [id] : [])));
    this.abimes = new Set(delabrees.size ? etat.meubles.flatMap((f) => (f.maisonId !== null && delabrees.has(f.maisonId) ? [f.id] : [])) : []);
    const clotures = new Map<string, TraceAbimee>();
    if (etat.simulation?.treilles) for (const { id, type, trace } of etat.traces) if (type === 'rang_vigne') {
      const vendange = !!lireRang(etat, id)?.vendange;
      const plante = lireRangEnChantier(etat, id);
      if (!vendange && !plante) continue;
      const [xs, ys] = [trace.map((q) => q.x), trace.map((q) => q.y)];
      const [x0, y0, x1, y1] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
      const bati = plante?.map(({ a, b, de, fait }) => ({ famille: 'trace', a, b, de, etat: fait ? 'fait' as const : 'a_faire' as const, part: fait ? 1 : 0 }));
      clotures.set(id, { usure: 0, couche: [], ...(vendange && { vendange: true as const }), ...(bati && { bati }) });
      places.set(`v:${id}`, { cle: `${vendange}${bati ? JSON.stringify(bati.map((q) => [q.de, q.etat])) : ''}`, zone: carre({ x: (x0 + x1) / 2, y: (y0 + y1) / 2 }, Math.max(x1 - x0, y1 - y0) / 2 + 2) });
    }
    const couches = new Set<string>();
    if (usee) {
      const tombes = degats(etat);
      for (const d of tombes) if (d.genre === 'epouvantail' && d.objetId !== undefined) {
        couches.add(d.objetId);
        places.set(`k:${d.objetId}`, { cle: '', zone: carre(d.a, 3) });
      }
      for (const t of etat.traces) {
        if (t.type !== 'cloture_piquets' && t.type !== 'cloture_tressee') continue;
        const b = { x0: Math.min(...t.trace.map((p) => p.x)) - 0.5, y0: Math.min(...t.trace.map((p) => p.y)) - 0.5, x1: Math.max(...t.trace.map((p) => p.x)) + 0.5, y1: Math.max(...t.trace.map((p) => p.y)) + 0.5 };
        const dedans = (p: Vec): boolean => p.x > b.x0 && p.x < b.x1 && p.y > b.y0 && p.y < b.y1;
        const couche = tombes.filter((d) => d.genre === 'cloture' && d.type === t.type && dedans(d.a) && dedans(d.b)).map(({ a, b: fin }) => ({ a, b: fin }));
        const palier = palierUsure(1 - etatCloture(etat, t.id));
        if (!palier && !couche.length) continue;
        clotures.set(t.id, { usure: USURES[palier], couche });
        places.set(`u:${t.id}`, { cle: `${palier}${JSON.stringify(couche)}`, zone: { x0: b.x0 - 2.5, y0: b.y0 - 2.5, x1: b.x1 + 2.5, y1: b.y1 + 2.5 } });
      }
    }
    this.lireLesMaisonsMalTenues(etat, toits, clotures, places, poser);
    const f = usee ? feuDeToit(etat) : null;
    const feu = f && { maisonId: f.maisonId, force: f.eteint ? 0 : Math.max(1, Math.round(f.force * 4)) / 4 };
    if (feu) places.set(`i:${feu.maisonId}`, { cle: String(feu.force), zone: carre(etat.maisons.find((m) => m.id === feu.maisonId)!, 16) });
    const panneaux = new Map<string, readonly FeuilletAffiche[]>();
    if (etat.simulation?.avis?.length) for (const e of etat.exterieurs) {
      const l = e.type === 'babillard' ? feuilles(etat, e.id) : [];
      if (!l.length) continue;
      panneaux.set(e.id, l);
      places.set(`v:${e.id}`, { cle: JSON.stringify(l), zone: carre(e, 3) });
    }
    Object.assign(this, { ouvrages, travaux, feuilles: panneaux, toits, clotures, couches, feu, appuis, caravane, maisons, rallonges, objets, abords, eteints, cleEteints: [...eteints].map(([id, e]) => id + e).join() });
  }

  /** Les maisons que les familles bâtissent, et ce qu'elles plantent sur leur terre : bornes, cordeau, toile, fanion. */
  private lireFamilles(etat: EtatJeu, maisons: Map<string, MaisonEnChantier>, places: Map<string, { cle: string; zone: Boite }>, poser: (pose: Pose, r: number) => void): void {
    const base = { modele: 0, angle: 0, echelle: 1, vers: 0, part: 0, fin: 0 };
    for (const t of tentesDesFamilles(etat)) poser(poseRecolte(`f:${t.id}/toile`, t, { ...base, quoi: 'toile', type: '', graine: t.graine, angle: t.angle }), 2.5);
    for (const z of etat.simulation?.familles?.village?.zones ?? []) {
      poser(poseRecolte(`f:${z.id}/limite`, { x: z.x + z.l / 2, y: z.y + z.h / 2 }, { ...base, quoi: 'commune', type: `${z.l}x${z.h}`, graine: 1 }), Math.max(z.l, z.h) / 2 + 1);
      [[z.x, z.y], [z.x + z.l, z.y], [z.x + z.l, z.y + z.h], [z.x, z.y + z.h]].forEach(([x, y], i) => poser(poseRecolte(`f:${z.id}/borne-${i}`, { x: x!, y: y! }, { ...base, quoi: 'borne', type: '#4f9a62', graine: i + 5 }), 0.8));
    }
    // Tes couleurs : un grand fanion devant ta maison, un petit à la porte de chacune des autres.
    const c = etat.simulation?.lignee?.couleurs;
    if (c) {
      const prises = new Set(occupants(etat).flatMap((f) => f.terre?.maisonId ?? []));
      const miennes = etat.maisons.filter((h) => !estDeFamille(h.id) && !prises.has(h.id) && estCouverte(etat, h));
      const premiere = miennes.find((h) => h.id === etat.simulation!.lignee!.maisonId) ?? miennes[0];
      for (const h of miennes) {
        const porte = placerOuvertures(h).find((q) => q.ouverture.type === 'porte' && q.segment.type === 'exterieur');
        if (!porte) continue;
        const [co, si] = [Math.cos(h.angle), Math.sin(h.angle)];
        const tourner = (q: { x: number; y: number }): { x: number; y: number } => ({ x: q.x * co - q.y * si, y: q.x * si + q.y * co });
        const [k, normale] = [tourner(porte.centre), tourner(porte.segment.normale)];
        const o = { centre: { x: h.x + k.x, y: h.y + k.y }, normale };
        const grand = h === premiere;
        const [d, e] = grand ? [1.25, 1.35] : [0.95, 0.75];
        poser(poseRecolte(`f:mien/${h.id}/fanion`, { x: o.centre.x + o.normale.x * e - o.normale.y * d, y: o.centre.y + o.normale.y * e + o.normale.x * d - (grand ? 0.9 : 0.5) }, { ...base, quoi: 'fanion', type: `${TEINTES[c.a].teinte}|${TEINTES[c.b].teinte}|${c.dessin}|${grand ? 0.85 : 0.5}`, graine: 3 }), 2);
      }
    }
    for (const p of planchesDeVente(etat)) poser(poseRecolte(`f:${p.id}/planche`, p, { ...base, quoi: 'planche', type: p.quoi, graine: p.graine, angle: p.angle }), 1);
    for (const f of occupants(etat)) {
      const p = f.terre?.parcelle;
      if (!p) continue;
      // Une terre laissée n'est plus à personne : ses bornes sont blanchies.
      const teinte = f.membres.length ? COULEURS_FAMILLES[f.gouts.couleur].teinte : '#f3ead6';
      const coins = [[p.x, p.y], [p.x + p.l, p.y], [p.x + p.l, p.y + p.h], [p.x, p.y + p.h]] as const;
      coins.forEach(([x, y], i) => poser(poseRecolte(`f:${f.id}/borne-${i}`, { x, y }, { ...base, quoi: 'borne', type: teinte, graine: f.numero * 4 + i }), 0.8));
      const plan = f.chantier && f.chantier.fait < f.chantier.maison ? etat.maisons.find((m) => m.id === f.maison!.id) : undefined;
      // Une fois la clôture plantée, le cordeau ne sert plus.
      const cloture = etat.traces.some((t) => t.id === f.traces?.[0]?.id);
      if (!cloture) poser(poseRecolte(`f:${f.id}/cordeau`, { x: p.x + p.l / 2, y: p.y + p.h / 2 }, { ...base, quoi: 'cordeau', type: `${p.l}x${p.h}`, graine: f.numero }), Math.max(p.l, p.h) / 2 + 1);
      const [entree, pancarte] = [f.chemins?.['entree']?.[0], f.exterieurs?.[0]];
      if (f.membres.length && f.maison && entree && pancarte && (f.etape === 'installee' || (f.chantier && f.chantier.fait >= f.chantier.maison))) {
        // Le fanion, de l'autre côté de l'entrée que la pancarte, un pas en dedans.
        const [c, s] = [Math.cos(f.maison.angle), Math.sin(f.maison.angle)];
        const k = (pancarte.x - entree.x) * c + (pancarte.y - entree.y) * s;
        poser(poseRecolte(`f:${f.id}/fanion`, { x: pancarte.x - 2 * k * c + 0.5 * s, y: pancarte.y - 2 * k * s - 0.5 * c }, { ...base, quoi: 'fanion', type: f.gouts.couleur, graine: f.numero }), 2);
      }
      if (!plan) continue;
      const { rang, part } = etapeDeLeurMaison(f);
      const faite = (id: string): number => { const i = ETAPES_CHANTIER.findIndex((e) => e.id === id); return i < rang ? 1 : i > rang ? 0 : part; };
      const phase = (nom: string): number => ETAPES_CHANTIER.reduce((s, e) => s + (e.phase === nom ? (e.part ?? 0) * faite(e.id) : 0), 0);
      const dessin = { fondations: phase('fondations'), murs: phase('murs'), charpente: phase('charpente'), toit: phase('toit'), sols: phase('sols'), portes: faite('portes'), fenetres: faite('fenetres'), ouvertures: (faite('portes') + 2 * faite('fenetres')) / 3 };
      const crans = Object.fromEntries(Object.entries(dessin).map(([k, v]) => [k, cranDe(v)])) as unknown as DessinChantier;
      maisons.set(plan.id, { dessin: crans, couverte: toitFini(dessin) });
      const r = Math.max(3, ...plan.pieces.flatMap((q) => q.contour.map((c) => Math.hypot(c.x, c.y)))) + 5;
      places.set(`h:${plan.id}`, { cle: Object.values(crans).join(), zone: carre(plan, r) });
    }
  }

  /** Leur toit fuit : il est vieux, et percé. Une maison laissée s'abîme tout au long de l'année, et le lierre la gagne. */
  private lireLesMaisonsMalTenues(etat: EtatJeu, toits: Map<string, ToitUse>, clotures: Map<string, TraceAbimee>, places: Map<string, { cle: string; zone: Boite }>, poser: (pose: Pose, r: number) => void): void {
    const s = etat.simulation?.familles;
    const vieillir = (h: { id: string; x: number; y: number }, toit: ToitUse): void => { toits.set(h.id, toit); places.set(`t:${h.id}`, { cle: cleDuToit(toit), zone: carre(h, 11) }); };
    for (const f of s?.familles ?? []) if (f.maison && f.compte && f.compte.toit >= TOIT.fuit) vieillir(f.maison, { palier: 'troue', trous: 1 });
    for (const l of s?.laissees ?? []) {
      const e = etatLaissee(l, etat.simulation!.pas);
      if (l.terre.facon === 'maison') continue;
      const murs = mursUses(etat, l.maison.id);
      const use = e > 0.85 ? 0 : e > 0.6 ? 1 : e > 0.35 ? 2 : 3;
      if (use || murs) vieillir(l.maison, { ...(murs && { murs }), palier: (['neuf', 'patine', 'vieilli', 'troue'] as const)[use]!, trous: use === 3 ? 3 : use === 2 ? 1 : 0 });
      for (const t of l.traces) if (use) { clotures.set(t.id, { usure: USURES[use]!, couche: [] }); places.set(`u:${t.id}`, { cle: `${use}`, zone: carre(l.maison, 20) }); }
      if (use < 2) continue;
      const pts = l.maison.pieces.flatMap((p) => p.contour);
      const [x0, y0, x1, y1] = [Math.min(...pts.map((p) => p.x)), Math.min(...pts.map((p) => p.y)), Math.max(...pts.map((p) => p.x)), Math.max(...pts.map((p) => p.y))];
      const [c, sn] = [Math.cos(l.maison.angle), Math.sin(l.maison.angle)];
      poser(poseRecolte(`f:${l.id}/lierre`, { x: l.maison.x + x0 * c - y0 * sn, y: l.maison.y + x0 * sn + y0 * c }, { modele: 0, echelle: 1, vers: 0, fin: 0, angle: l.maison.angle, quoi: 'lierre', type: `${(x1 - x0).toFixed(2)}x${(y1 - y0).toFixed(2)}`, graine: l.numero ?? 1, part: use === 2 ? 0.6 : 1 }), 9);
    }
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

  private lirePres(etat: EtatJeu, places: Map<string, { cle: string; zone: Boite }>): void {
    const poses = new Map<string, Placee>();
    // La neige couvre tout : le pré n'est plus que de la neige.
    const l = climatDe(etat).neige > 0.45 ? [] : (lireElevage(etat)?.pres ?? []);
    for (const p of l) {
      const phase = p.phase === 'seche' || p.phase === 'sec' ? p.phase : 'pousse';
      for (const q of carreauxDuPre(p.cases, phase, phase === 'pousse' ? p.herbe : p.avancement, phase === 'seche' || p.phase === 'pousse' ? 0 : p.avancement)) {
        const id = `y:${p.id}/${q.nom}`;
        const avant = this.posesPres.get(id);
        poses.set(id, avant && avant.pose.cle === q.cle ? avant : { place: q.boite, pose: posePre(id, q.cle, q.sujet, q.boite) });
        places.set(id, { cle: q.cle, zone: q.boite });
      }
    }
    this.posesPres = poses;
    this.pres = [...poses.values()];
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
