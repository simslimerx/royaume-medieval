import { climatPour } from '../../carte/saisons';
import { sauvageDe } from '../../modele';
import { croissanceDe } from '../../modele/croissance';
import { parIdentifiant } from '../../modele/index-spatial';
import { SAC } from '../../simulation/donnees/ressources';
import { ATELIERS, ateliersDesFamilles, croutesDeSel, ETABLE, type IdAtelier, lireCases, lireElevage, lireFours, reservesVues, aRamasserAuPied, culturesActives, fauchee, jeunesArbres, marquesAuSol, recolteActive, outils, piedDe, stocks, tachesMarquees, arbresLaisses } from '../../simulation';
import type { RAMASSAGE } from '../../simulation/donnees/travaux';
import type { Sauvage } from '../../carte/contrat';
import type { Vec } from '../../rendu/contrat';
import { graineTexte } from '../../rendu/alea';
import type { Boite } from '../../rendu/formes';
import type { EtatJeu } from '../contrat';
import { paliersDeTas, piecesQuiRestent, quantiteDuPalier } from '../../rendu/chantiers';
import { MEUBLES } from '../../donnees/meubles';
import { versMonde } from './placement';
import { ouvrageDe } from './vie';
import { type Garde, type Pose, type Stocke, type SujetRecolte, poseAuSol, poseFauchee, poseRecolte, poseSauvage } from './sujets';

/**
 * Ce que le travail des gens laisse voir : l'arbre qu'on entaille, couché puis débité, sa souche, le rocher qu'on casse, les tas
 * à terre, et les réserves plus ou moins pleines. Le moteur en fait des poses comme les autres ; l'avancement va par crans, chacun
 * peint une fois par un ouvrier pendant que le précédent reste à l'écran.
 */

/** Crans de l'entaille, de l'ébranchage, du débitage et du rocher ; de l'âge d'une souche ; d'un tas ou d'une réserve. */
const CRANS = { entame: 16, couche: 10, rocher: 10, souche: 8, plein: 8, fauche: 5 } as const;
/** Les crans changent lentement : lire la simulation cinq fois par seconde suffit. */
const CADENCE = 200;
/** Réserves dont le dessin suit ce qu'elles contiennent (option `plein` de `creerExterieur`). */
const SE_REMPLISSENT: ReadonlySet<string> = new Set(['bucher', 'tas_pierres', 'tas_sable', 'meule_foin', 'grenier_pilotis', 'parc_minerai', 'appentis_charbon', 'mangeoire']);
/**
 * Rangements qui montrent chaque sorte à sa place, et ce qui comble une place (celles des dessins : `rangements-minerais.ts` et
 * `rangements-metaux.ts` dans `src/rendu`). On compte par huitièmes de place.
 */
const PAR_SORTE: Readonly<Record<string, number>> = { parc_minerai: 60, appentis_charbon: 60, ratelier_barres: 10, ecrin_gemmes: 6 };
/** Ceux qui ne se remplissent qu'avec les cultures et la cuisine. */
const AVEC_CULTURES: ReadonlySet<string> = new Set(['fumoir']);
/** Crans d'usure d'un outil pendu ; clous d'un râtelier, serrés. */
const PRESENTOIRS_A_OUTILS: ReadonlySet<string> = new Set(['presentoir_outils', 'presentoir_ratelier']);
const [CRANS_USURE, OUTILS_PAR_RATELIER] = [4, 12] as const;

export interface Recoltee {
  pose: Pose;
  /** Ce qu'elle remplace dans le décor, dès qu'elle est prête : identifiant du sauvage ou de l'objet planté. */
  cache?: string;
  rayon: number;
  /** Tas au fond de la mine : son étage. */
  etage?: number;
  /** Dessins à préparer d'avance : la suite se montre alors sans attendre. */
  suite: readonly Pose[];
}

/** Un arbre, tel que le décor le montre. */
interface Origine {
  type: string;
  modele: number;
  graine: number;
  angle: number;
  echelle: number;
  rocher?: boolean;
}

/** Par huitièmes : vide seulement à 0, plein seulement à 1. */
export const remplissage = (v: number): number => (v <= 0 ? 0 : v >= 1 ? 1 : Math.max(1, Math.min(CRANS.plein - 1, Math.round(v * CRANS.plein))) / CRANS.plein);
const parSorte = (type: string, contenu: Readonly<Record<string, number | undefined>>): Stocke => {
  const huitieme = PAR_SORTE[type]! / 8;
  return Object.fromEntries(Object.entries(contenu).filter(([, q]) => q! > 0).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, q]) => [k, Math.max(1, Math.min(8, Math.round(q! / huitieme))) * huitieme]));
};
/** Case par case, comme les rangements à cases se dessinent : « <case>/<ressource> », par huitièmes de case. */
const parCase = (etat: EtatJeu, objetId: string): Stocke | undefined => {
  const v = lireCases(etat, objetId);
  return v ? Object.fromEntries(v.cases.flatMap((c, i) => (c.ressource && c.quantite > 0 ? [[`${i}/${c.ressource}`, (Math.max(1, Math.min(8, Math.round((c.quantite / v.par) * 8))) * v.par) / 8] as const] : []))) : undefined;
};
const cran = (v: number, n: number): number => Math.max(0, Math.min(n, Math.round(v * n))) / n;

/** Pièces encore à ramasser au pied de ce sauvage, ou de ce qui est posé (`commeSauvage`) : branches, pierres ou baies. */
function piecesDe(etat: EtatJeu, s: Sauvage | undefined): number {
  const q = s && aRamasserAuPied(etat, s);
  return q ? piecesQuiRestent(q.ressource as keyof typeof RAMASSAGE, q.part) : 0;
}
/** Ce qu'il y a à ramasser au pied d'un sauvage, ou null. À lire peu souvent : `Recolte.auSol` s'en souvient. */
export function aRamasser(etat: EtatJeu, s: Sauvage): Pose | null {
  const n = recolteActive(etat) ? piecesDe(etat, s) : 0;
  return n ? poseAuSol(s, n) : null;
}

export class Recolte {
  liste: readonly Recoltee[] = [];
  /** Part remplie des réserves du dehors, par identifiant d'objet. */
  pleins: ReadonlyMap<string, number> = new Map();
  /** Parc à minerai, appentis à charbon : combien de chaque sorte. */
  sortes: ReadonlyMap<string, Stocke> = new Map();
  /** Ce que gardent les meubles de réserve d'intérieur, et les outils pendus aux râteliers. Vide tant que ces réglages sont éteints. */
  gardes: ReadonlyMap<string, Garde> = new Map();
  /** Travaux demandés mais pas commencés : place et rayon. */
  designes: readonly { x: number; y: number; r: number }[] = [];
  private auSolLu: { cle: string; ramasses: unknown; poses: Map<Sauvage, Pose | null> } = { cle: '', ramasses: null, poses: new Map() };
  /** Ce qu'il y a à ramasser au pied d'un sauvage ; relu quand on a ramassé, quand un endroit se regarnit, et à la saison suivante. */
  auSol(etat: EtatJeu, s: Sauvage): Pose | null {
    const jour = Math.floor(etat.horloge.jour ?? 0);
    if (jour !== this.jour) [this.jour, this.saison] = [jour, climatPour(jour + 0.5).saison];
    const cle = `${this.saison}|${etat.simulation?.seulement ?? ''}|${this.etatRamasses}`;
    const ramasses = etat.simulation?.ramasses;
    if (this.auSolLu.cle !== cle || this.auSolLu.ramasses !== ramasses) this.auSolLu = { cle, ramasses, poses: new Map() };
    let p = this.auSolLu.poses.get(s);
    if (p === undefined) this.auSolLu.poses.set(s, (p = aRamasser(etat, s)));
    return p;
  }
  private jour = -1;
  private saison = '';
  private etatRamasses = '';
  private lu: { taches: unknown; entames: unknown; stocks: unknown; marques: unknown; ramasses: unknown; sauvages: unknown; outils: unknown; fours: unknown; meubles: unknown; or: unknown; a: number } | null = null;
  private places = new Map<string, { cle: string; zone: Boite }>();
  /** Arbres plantés vus en train de tomber : une souche ne retient pas son essence. */
  private readonly tombes: (Origine & Vec)[] = [];
  private enleves: { de: unknown; liste: (Origine & Vec)[] } = { de: null, liste: [] };

  /** Relit la simulation si elle a changé ; rend les places où le dessin n'est plus le même. */
  suivre(etat: EtatJeu, t: number): Boite[] {
    const s = etat.simulation;
    if (!s || !etat.carte) {
      if (!this.lu) return [];
      this.lu = null;
      this.gardes = new Map();
      this.sortes = new Map();
      return this.changer([], new Map(), etat);
    }
    const { lu } = this;
    // L'or que l'on voit bouge avec les pièces, et avec ce que l'on finit de bâtir. Maisons éteintes : rien à suivre.
    const or = s.demeures ? `${Math.floor(s.pieces)}|${s.faits?.length ?? 0}` : undefined;
    const meme = !!lu && lu.or === or && lu.taches === s.taches && lu.entames === s.entames && lu.stocks === s.stocks && lu.marques === s.marques && lu.ramasses === s.ramasses && lu.sauvages === etat.carte.sauvages && lu.outils === s.outils && lu.fours === s.fours && (lu.meubles === etat.meubles || !(this.gardes.size || s.demeures));
    // Les souches vieillissent même quand rien d'autre ne bouge.
    if (lu && t - lu.a < (meme ? 5000 : CADENCE)) return [];
    this.lu = { taches: s.taches, entames: s.entames, stocks: s.stocks, marques: s.marques, ramasses: s.ramasses, sauvages: etat.carte.sauvages, outils: s.outils, fours: s.fours, meubles: etat.meubles, or, a: t };
    const liste: Recoltee[] = [];
    const designes: { x: number; y: number; r: number }[] = [];
    // Un arbre tombé que l'on a laissé là reste couché, sans personne autour.
    const laisses = s.entames ? arbresLaisses(etat).map(({ id, abattage }) => ({ tache: { id: `laisse:${id}`, genre: 'abattre' as const, sauvageId: id, exterieurId: id, x: 0, y: 0, rayon: 0, fait: 1 }, avancement: 0, abattage })) : [];
    if (s.taches.length || laisses.length) for (const { tache, avancement, abattage } of [...tachesMarquees(etat), ...laisses]) {
      const sauvage = tache.sauvageId === undefined ? undefined : sauvageDe(etat, tache.sauvageId);
      const plante = tache.exterieurId === undefined ? undefined : parIdentifiant(etat.exterieurs).get(tache.exterieurId);
      const cache = tache.sauvageId ?? tache.exterieurId;
      if (!tache.fait) {
        if (tache.genre !== 'glaner' && tache.genre !== 'deplacer_rocher') designes.push({ x: tache.x, y: tache.y, r: Math.max(0.55, tache.rayon + 0.25) });
        continue;
      }
      const ou = sauvage ?? plante;
      if (!ou || cache === undefined) continue;
      const o: Origine = sauvage ? origineDe(sauvage) : { type: plante!.type, modele: plante!.modele, graine: plante!.graine, angle: plante!.angle, echelle: (plante!.echelle ?? 1) * (croissanceDe(etat, plante!.id)?.couronne ?? 1) };
      const pose = (q: Partial<SujetRecolte> & Pick<SujetRecolte, 'quoi'>): Pose => poseRecolte(`r:${tache.id}`, ou, { ...o, part: 0, fin: 0, vers: abattage?.angle ?? 0, ...q });
      if (abattage) {
        if (!this.tombes.some((q) => q.x === ou.x && q.y === ou.y)) this.tombes.push({ ...o, x: ou.x, y: ou.y });
        if (this.tombes.length > 40) this.tombes.shift();
        const { debout, entaille, ebranche, debite } = abattage;
        const [n, m] = [CRANS.entame, CRANS.couche];
        const a = cran(entaille, n);
        const [b, c] = [cran(ebranche, m), cran(debite, m)];
        const suivante = debout ? (a < 1 ? pose({ quoi: 'entame', part: a + 1 / n }) : pose({ quoi: 'couche' })) : b < 1 ? pose({ quoi: 'couche', part: b + 1 / m }) : c < 1 ? pose({ quoi: 'couche', part: 1, fin: c + 1 / m }) : null;
        liste.push({
          pose: debout ? pose({ quoi: 'entame', part: Math.max(1 / n, a) }) : pose({ quoi: 'couche', part: b, fin: c }), cache, rayon: 8,
          suite: [suivante, debout ? pose({ quoi: 'couche' }) : poseSouche('suite', ou, o, 0)].flatMap((q) => (q ? [q] : [])),
        });
      } else if (tache.genre === 'enlever_rocher' && sauvage) {
        const k = cran(avancement, CRANS.rocher);
        liste.push({ pose: pose({ quoi: 'rocher', part: k }), cache, rayon: 4, suite: k < 1 ? [pose({ quoi: 'rocher', part: k + 1 / CRANS.rocher })] : [] });
      }
    }
    for (const q of marquesAuSol(etat)) {
      const connue = this.origine(etat, q);
      if (q.genre === 'terre_nue') {
        const reste = Math.ceil(q.reste * CRANS.souche - 1e-6) / CRANS.souche;
        if (reste > 0) liste.push({ pose: poseRecolte(`r:${q.id}`, q, { quoi: 'terre', type: '', modele: 0, graine: graineTexte(q.id) % 7, angle: 0, echelle: q.rayon, vers: 0, part: reste, fin: connue?.rocher ? 1 : 0 }), rayon: 3, suite: [] });
        continue;
      }
      const o = connue ?? { type: '', modele: 0, graine: graineTexte(q.id) % 997, angle: 0, echelle: 1 };
      liste.push({ pose: poseSouche(q.id, q, o, cran(1 - q.reste, CRANS.souche)), rayon: 2, suite: [] });
    }
    // La mer laisse du sel par endroits : la rive y blanchit.
    for (const c of croutesDeSel(etat)) liste.push({ pose: poseRecolte(`sel:${c.id}`, c, { quoi: 'sel', type: '', modele: 0, graine: graineTexte(c.id) % 97, angle: 0, echelle: Math.round(c.r * 10) / 10, vers: 0, part: 1, fin: 0 }), rayon: 3, suite: [] });
    // Une touffe fauchée reste rase le temps de repousser.
    for (const id of new Set((s.ramasses ?? []).flatMap((e) => e.sauvageId ?? []))) {
      const touffe = sauvageDe(etat, id);
      const part = touffe?.sorte === 'buisson' ? cran(fauchee(etat, touffe), CRANS.fauche) : 0;
      if (part > 0) liste.push({ pose: poseFauchee(touffe!, part), cache: id, rayon: 2, suite: [] });
    }
    const pleins = new Map<string, number>();
    const gardes = new Map<string, Garde>();
    const cultures = culturesActives(etat);
    /** Le meuble, s'il montre ce qu'il garde. */
    const interieur = (id: string): string | undefined => { const type = parIdentifiant(etat.meubles).get(id)?.type; return type !== undefined && (cultures || type in PAR_SORTE) ? type : undefined; };
    const sortes = new Map<string, Stocke>();
    for (const q of stocks(etat)) {
      if (q.objetId !== undefined && q.capacite) {
        const e = parIdentifiant(etat.exterieurs).get(q.objetId);
        if (e && (SE_REMPLISSENT.has(e.type) || (cultures && AVEC_CULTURES.has(e.type)))) pleins.set(e.id, remplissage(q.occupe / q.capacite));
        const cases = parCase(etat, q.objetId);
        if (e && cases) sortes.set(e.id, cases);
        if (e && e.type in PAR_SORTE) sortes.set(e.id, parSorte(e.type, q.contenu));
        const type = interieur(q.objetId);
        // Rangés avec les décors : eux aussi montrent ce qu'ils gardent.
        if (type !== undefined && type in PAR_SORTE) gardes.set(q.objetId, { plein: remplissage(q.occupe / q.capacite), stock: parSorte(type, q.contenu) });
        if (cases && !e) gardes.set(q.objetId, { plein: remplissage(q.occupe / q.capacite), stock: cases });
        else if (type !== undefined && type !== 'ratelier_outils' && MEUBLES[type]?.categorie === 'reserve') gardes.set(q.objetId, { plein: remplissage(q.occupe / q.capacite) });
      }
      if (q.genre !== 'sol' || q.porte) continue;
      const ici = q.etage !== undefined && { etage: q.etage };
      const graine = graineTexte(q.id) % 7;
      const base = { type: '', modele: 0, graine, angle: 0, echelle: 1, vers: 0, fin: 0 };
      if (q.baluchon) {
        liste.push({ pose: poseRecolte(`r:${q.id}`, q, { ...base, quoi: 'baluchon', part: Math.max(0.25, cran(q.occupe / (q.capacite ?? SAC), 4)) }), rayon: 2, suite: [], ...ici });
        continue;
      }
      // Un tas mêlé montre sa plus grosse part.
      const [r, n] = Object.entries(q.contenu).filter(([, y]) => y! > 0).sort((a, b) => b[1]! - a[1]!)[0] ?? [];
      if (r === undefined) continue;
      liste.push({ pose: poseRecolte(`r:${q.id}`, q, { ...base, quoi: 'tas', type: r, part: quantiteDuPalier(r, paliersDeTas(r, n!)) }), rayon: 2.5, suite: [], ...ici });
    }
    // Le râtelier de l'étable : ce qu'il tient ; et tant qu'il reste du foin à portée des bêtes, on l'y voit.
    const foins = etat.simulation?.elevage?.enclos.length ? etat.meubles.filter((m) => m.type === ETABLE.ratelier) : [];
    if (foins.length) {
      const enclos = lireElevage(etat)?.enclos ?? [];
      for (const m of foins) {
        const la = stocks(etat).find((q) => q.objetId === m.id);
        const e = enclos.find((x) => x.mangeoires.includes(m.id));
        gardes.set(m.id, { plein: Math.max(la?.capacite ? remplissage(la.occupe / la.capacite) : 0, e?.hiver.some((h) => h.ressource === 'fourrage' && h.la >= 1) ? 0.75 : 0) });
      }
    }
    // Les ateliers de la maison : vides, garnis, au travail ou prêts (`src/rendu/meubles/laine-lait.ts`).
    if (etat.meubles.some((m) => ATELIERS[m.type as IdAtelier]?.dedans)) for (const f of lireFours(etat)?.fours ?? []) if (f.bati && ATELIERS[f.type].dedans) {
      const { atelier, avance = 1 } = ouvrageDe(f);
      gardes.set(f.objetId, { plein: 1, stock: { etape: atelier === 'charger' && !avance ? 0 : ({ vide: 0, charger: 1, cuire: 2, prete: 3 }[atelier as 'vide'] ?? 1), part: avance } });
    }
    for (const a of ateliersDesFamilles(etat)) if (!a.dehors && a.au && a.type in ATELIERS) gardes.set(a.id, { plein: 1, stock: { etape: 2, part: 0.5 } });
    // Les outils que personne n'a en main pendent aux râteliers, de l'un à l'autre.
    const rateliers = etat.meubles.filter((m) => m.type === 'ratelier_outils');
    const libres = rateliers.length ? outils(etat)?.familles.flatMap((f) => f.outils.filter((o) => o.tenuPar === undefined)) : undefined;
    if (libres) rateliers.forEach((m, i) => gardes.set(m.id, { outils: libres.slice(i * OUTILS_PAR_RATELIER, (i + 1) * OUTILS_PAR_RATELIER).map((o) => ({ type: o.outil, qualite: o.qualite, usure: cran(1 - o.etat, CRANS_USURE) })) }));
    // Maisons allumées : ces meubles-là montrent ce qu'ils gardent à l'unité près, et les coffres leur or.
    for (const [id, stock] of reservesVues(etat)) gardes.set(id, { stock });
    // Un présentoir à outils montre ceux qu'il garde, puis ceux qui ne pendent à aucun râtelier et que personne ne tient.
    const presentoirs = s.demeures ? etat.meubles.filter((m) => PRESENTOIRS_A_OUTILS.has(m.type) && gardes.has(m.id)) : [];
    if (presentoirs.length) {
      const reste = (outils(etat)?.familles.flatMap((f) => f.outils.filter((o) => o.tenuPar === undefined)) ?? []).slice(rateliers.length * OUTILS_PAR_RATELIER);
      for (const m of presentoirs) {
        const stock = { ...gardes.get(m.id)!.stock };
        for (const o of reste.splice(0, Math.max(0, (m.type === 'presentoir_outils' ? 12 : 16) - (stock['outils'] ?? 0)))) { const k = `${o.outil}/${o.qualite}`; stock[k] = (stock[k] ?? 0) + 1; }
        gardes.set(m.id, { stock });
      }
    }
    this.gardes = gardes;
    this.sortes = sortes;
    this.designes = designes;
    // Endroits déjà ramassés, en tout ou en partie, et pas encore regarnis.
    const ramasses = (s.ramasses ?? []).map((e) => ({ x: e.x, y: e.y, id: e.id, n: piecesDe(etat, piedDe(etat, e)) }));
    return this.changer(liste, pleins, etat, designes, ramasses);
  }

  private changer(liste: readonly Recoltee[], pleins: ReadonlyMap<string, number>, etat: EtatJeu, designes: readonly { x: number; y: number; r: number }[] = [], ramasses: readonly { x: number; y: number; id: string; n: number }[] = []): Boite[] {
    const places = new Map<string, { cle: string; zone: Boite }>();
    const carre = (p: Vec, r: number): Boite => ({ x0: p.x - r, y0: p.y - r, x1: p.x + r, y1: p.y + r });
    for (const q of liste) places.set(q.pose.id, { cle: q.pose.cle, zone: carre(q.pose, q.rayon) });
    for (const [id, k] of pleins) places.set(`p:${id}`, { cle: `${k}${this.sortes.has(id) ? JSON.stringify(this.sortes.get(id)) : ''}`, zone: carre(parIdentifiant(etat.exterieurs).get(id)!, 3) });
    for (const [id, g] of this.gardes) {
      const m = parIdentifiant(etat.meubles).get(id)!;
      const plan = m.maisonId === null ? undefined : (parIdentifiant(etat.maisons).get(m.maisonId) ?? etat.enceintes?.find((q) => q.id === m.maisonId));
      places.set(`g:${id}`, { cle: JSON.stringify(g), zone: carre(plan ? versMonde(plan, m) : m, 2) });
    }
    for (const q of designes) places.set(`d:${q.x},${q.y}`, { cle: '', zone: carre(q, 0) });
    // Un arbre planté a grandi, ou laisse tomber une branche de plus.
    const jeunes = jeunesArbres(etat);
    for (const q of jeunes) places.set(`j:${q.id}`, { cle: `${q.couronne}|${q.branches}${q.sec ? '|sec' : ''}`, zone: carre(q, 5) });
    this.etatRamasses = [...ramasses.map((q) => `${q.id}:${q.n}`), ...jeunes.map((q) => `${q.id}:${q.branches}`)].join();
    // Le dessin entoure l'arbre, l'endroit est à son pied.
    for (const q of ramasses) places.set(`x:${q.id}`, { cle: String(q.n), zone: carre(q, 7) });
    const zones: Boite[] = [];
    for (const [id, q] of places) if (this.places.get(id)?.cle !== q.cle) zones.push(q.zone);
    for (const [id, q] of this.places) if (!places.has(id)) zones.push(q.zone);
    this.places = places;
    this.liste = liste;
    this.pleins = pleins;
    return zones;
  }

  /** D'où vient une souche ou une terre nue : on le retrouve parmi ce que le travail a enlevés du pays. */
  private origine(etat: EtatJeu, p: Vec): Origine | undefined {
    const { sauvages } = etat.carte!;
    if (this.enleves.de !== sauvages) {
      const intact: EtatJeu = { ...etat, carte: { ...etat.carte!, sauvages: [] } };
      this.enleves = { de: sauvages, liste: sauvages.flatMap((c) => {
        const s = c.x === undefined ? sauvageDe(intact, c.id) : undefined;
        return s && s.sorte !== 'buisson' ? [{ ...origineDe(s), x: s.x, y: s.y, rocher: s.sorte === 'rocher' }] : [];
      }) };
    }
    const ici = (q: Vec): boolean => Math.hypot(q.x - p.x, q.y - p.y) < 0.3;
    return this.tombes.find(ici) ?? this.enleves.liste.find(ici);
  }
}

function origineDe(s: Parameters<typeof poseSauvage>[0]): Origine {
  const p = poseSauvage(s);
  return { type: s.type, modele: s.modele, graine: p.sujet.genre === 'sauvage' ? p.sujet.graine : 1, angle: p.angle, echelle: s.echelle };
}
const poseSouche = (id: string, ou: Vec, { type, graine, angle, echelle }: Origine, age: number): Pose => poseRecolte(`r:${id}`, ou, { quoi: 'souche', type, modele: 0, graine, angle, echelle, vers: 0, part: age, fin: 0 });
