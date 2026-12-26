import { ROCHES, type Roche } from '../../carte/contrat';
import { type VueEtage, type VueEtages, type VueRoche, eauxCreusees, filons, lireEtages, roche, seuilDeMine } from '../../simulation';
import { EBOULIS_JOURS } from '../../simulation/donnees/montagne';
import { type FilonVu, type PuitsMine, soutenementsEtage, vueDesEaux } from '../../rendu/terrain';
import type { Vec } from '../../rendu/contrat';
import { carteDe } from '../../modele';
import type { Affichage, EtatJeu } from '../contrat';
import type { EtageMontre, Fouilles } from './fouilles-dessin';

/**
 * Ce que les gens ont creusé : canaux et remblais, carrières, mines et demeures. Rien de tout cela ne change la carte : le dessin seul
 * la retouche, tuile par tuile. Null tant qu'il n'y a rien.
 */

/** Dans `Affichage.toitsOuverts`, à côté des maisons : la montagne tout entière. Le nom d'une demeure l'ouvre aussi. */
export const MONTAGNE = 'montagne';

/** Les étages ne se relisent qu'à cette cadence (ms) : un filon se vide lentement. */
const CADENCE = 200;
/** Jusqu'où le minerai se voit autour du mur que l'on frappe (m). */
const RAYON_FILON = 2.1;
/** Jours que met l'herbe à reprendre une entrée effondrée, et secondes que met sa poussière à retomber. */
const [REPRISE, POUSSIERE] = [EBOULIS_JOURS, 4.8] as const;
/** Crans de l'une et de l'autre. */
export const CRANS_EBOULIS = { reprise: 8, poussiere: 16 } as const;

/** Une entrée qui vient de s'effondrer. */
export interface Eboulis extends Vec {
  id: string;
  angle: number;
  largeur: number;
  roche: Roche;
  /** 0 frais, 1 la roche s'est refermée ; par crans. */
  reprise: number;
  /** Poussière en l'air, par crans : 1 au moment où tout tombe. */
  poussiere: number;
}
/** Où est quelqu'un, un tas ou une bête. `etage` absent : dehors, ou au premier étage si l'on y a creusé. */
type Place = Vec & { etage?: number };

let numero = 0;
const AUCUN: Fouilles['filons'] = [];
const jourDe = (etat: EtatJeu): number => (etat.horloge.jour ?? 0) + etat.horloge.heure / 24;

export class Fouille {
  vue: Fouilles | null = null;
  /** Étage que l'on regarde : 0 dehors, −1 et plus bas sous terre. Null : réglage éteint, ou personne n'en a choisi. */
  etage: number | null = null;
  /** Entrées effondrées depuis peu. Les règles s'en souviennent (`montagne.eboulis`) ; la poussière, elle, n'est que pour qui l'a vue tomber. */
  eboulis: readonly Eboulis[] = [];
  private lu: { montagne: unknown; filons: Fouilles['filons']; cle: string } = { montagne: null, filons: [], cle: '' };
  private dedans: { de: unknown; cases: Set<string> } = { de: null, cases: new Set() };
  private etages: { de: unknown; vue: VueEtages | null; a: number } = { de: null, vue: null, a: -Infinity };
  private readonly montres = new Map<number, { cle: string; roche: VueRoche; de: unknown; m: EtageMontre }>();
  private readonly vues = new Map<number | null, Fouilles>();
  private tombante: { ou: Omit<Eboulis, 'reprise' | 'poussiere' | 'id'>; revision: number } | null = null;
  /** L'entrée que l'on est en train de faire tomber : son nuage se peint d'avance. */
  get imminente(): Eboulis | null {
    return this.tombante && { ...this.tombante.ou, id: 'imminente', reprise: 0, poussiere: 1 };
  }
  private readonly tombees: { e: Omit<Eboulis, 'reprise' | 'poussiere'>; jour: number; a: number; revision: number; pays: string }[] = [];

  /** Relit ; vrai si le dessin a changé. `joueur` : où il est, car il ouvre la montagne en y entrant. `etage` : celui que l'écran demande. */
  suivre(etat: EtatJeu, ouverts: readonly string[], joueur: Place | undefined, etage?: Affichage['etage'], t = performance.now()): boolean {
    const s = etat.simulation;
    const creuse = s?.terrassement ? eauxCreusees(etat) : null;
    const eaux = creuse && (creuse.canaux.length || creuse.fosses.length || creuse.remblais.length || creuse.enCours.length) ? vueDesEaux(creuse, s!.pas) : null;
    const mine = s?.montagne ? roche(etat) : null;
    if (mine && this.lu.montagne !== s!.montagne) {
      // Chaque coup de pic change `montagne` ; la liste, elle, garde sa référence tant qu'elle dit la même chose.
      const vus = filons(etat);
      const cle = JSON.stringify(vus);
      this.lu = { montagne: s!.montagne, filons: cle === this.lu.cle ? this.lu.filons : vus, cle };
    }
    if (mine !== this.dedans.de) this.dedans = { de: mine, cases: new Set(mine ? [...mine.galeries, ...mine.demeures.flatMap((d) => d.cases)].map((c) => `${c.x},${c.y}`) : []) };
    const relus = this.lireEtages(etat, mine, t);
    this.etage = this.etages.vue && etage?.lieu === MONTAGNE ? Math.max(-5, Math.min(0, Math.round(etage.n))) : null;
    const { etage: n } = this;
    const la = joueur && (joueur.etage ?? -1) >= -1 && this.sous(joueur);
    const ouvert = n !== null ? n === -1 : !!mine && (ouverts.includes(MONTAGNE) || mine.demeures.some((d) => ouverts.includes(d.id)) || !!la);
    const v = this.vue;
    if (!eaux && !mine) {
      this.vue = null;
      this.vues.clear();
      return v !== null || relus;
    }
    this.base = { eaux, roche: mine, filons: mine ? this.lu.filons : AUCUN };
    this.vue = this.vuePour(n, ouvert);
    return this.vue !== v || relus;
  }
  private base: Pick<Fouilles, 'eaux' | 'roche' | 'filons'> = { eaux: null, roche: null, filons: AUCUN };

  /** Le pays vu à cet étage. Le même objet tant que rien n'y change. */
  vuePour(n: number | null, ouvert = n === -1): Fouilles {
    const etage = n !== null && n < 0 ? this.montrer(n) : undefined;
    const v = this.vues.get(n);
    const { eaux, roche: r, filons: f } = this.base;
    if (v && v.eaux === eaux && v.roche === r && v.ouvert === ouvert && v.filons === f && v.etage === etage) return v;
    const neuve = { no: ++numero, eaux, roche: r, filons: f, ouvert, ...(etage && { etage }) };
    this.vues.set(n, neuve);
    return neuve;
  }
  /** Les étages juste au-dessus et juste au-dessous de celui que l'on regarde : de quoi les peindre d'avance. */
  voisines(): Fouilles[] {
    const { etage: n, etages: { vue } } = this;
    return n === null || !vue ? [] : [n - 1, n + 1].filter((k) => k === 0 || vue.creuses.includes(k)).map((k) => this.vuePour(k));
  }

  /** Vrai si une entrée vient de tomber, ou si son éboulis a changé d'allure. */
  private lireEtages(etat: EtatJeu, mine: VueRoche | null, t: number): boolean {
    const l = this.etages;
    const s = etat.simulation;
    if (!s?.montagne?.filons || !mine) {
      if (l.vue) {
        Object.assign(l, { de: null, vue: null, a: -Infinity });
        this.montres.clear();
        this.vues.clear();
      }
      this.tombante = null;
      this.tombees.length = 0;
      return this.vieillir(etat, t);
    }
    if (l.de !== s && (t - l.a >= CADENCE || !l.vue)) {
      Object.assign(l, { de: s, vue: lireEtages(etat), a: t });
      this.totaux = new Map(s.montagne.projets.map((p) => [p.id, p.cases.length]));
      const { effondrement: e } = l.vue!;
      const revision = s.montagne.revision ?? 0;
      if (e) {
        const ou = seuilDeMine(etat, e);
        this.tombante = { ou: { ...ou, roche: this.rocheEn(etat, ou) }, revision };
      }
      else if (this.tombante) {
        const { ou } = this.tombante;
        if (revision > this.tombante.revision) this.tombees.push({ e: { ...ou, id: `${ou.x},${ou.y}/${revision}` }, jour: jourDe(etat), a: t, revision, pays: paysDe(etat) });
        this.tombante = null;
      }
    }
    return this.vieillir(etat, t);
  }
  /** Cases de chaque chantier de roche, celles déjà creusées comprises. */
  private totaux: ReadonlyMap<string, number> = new Map();
  private vieillir(etat: EtatJeu, t: number): boolean {
    const retenues = etat.simulation?.montagne?.eboulis ?? [];
    if (!this.tombees.length && !this.eboulis.length && !retenues.length) return false;
    const [jour, pays, revision] = [jourDe(etat), paysDe(etat), etat.simulation?.montagne?.revision ?? 0];
    // Celles d'une partie rouverte : on ne les a pas vues tomber.
    const relues = retenues.filter((r) => !this.tombees.some((q) => q.pays === pays && Math.abs(q.jour - r.jour) < 1 && Math.hypot(q.e.x - r.x, q.e.y - r.y) < 0.6))
      .map((r) => ({ e: { x: r.x, y: r.y, angle: r.angle, largeur: r.largeur, roche: this.rocheEn(etat, r), id: `${r.x},${r.y}/j${r.jour.toFixed(2)}` }, jour: r.jour, a: -Infinity, revision: 0, pays }));
    const liste = [...this.tombees, ...relues].flatMap((q): Eboulis[] => {
      const reprise = Math.floor(((jour - q.jour) / REPRISE) * CRANS_EBOULIS.reprise + 1e-6) / CRANS_EBOULIS.reprise;
      // Une autre partie, un retour en arrière, une galerie rouverte au même endroit : il n'y a plus d'éboulis.
      if (reprise < 0 || reprise >= 1 || q.pays !== pays || revision < q.revision || this.sous({ x: q.e.x - Math.cos(q.e.angle) * 0.5, y: q.e.y - Math.sin(q.e.angle) * 0.5 })) return [];
      return [{ ...q.e, reprise, poussiere: Math.max(0, 1 - Math.floor(((t - q.a) / 1000 / POUSSIERE) * CRANS_EBOULIS.poussiere) / CRANS_EBOULIS.poussiere) }];
    });
    const pareils = liste.length === this.eboulis.length && liste.every((q, i) => { const p = this.eboulis[i]!; return p.id === q.id && p.reprise === q.reprise && p.poussiere === q.poussiere; });
    if (!pareils) this.eboulis = liste;
    return !pareils;
  }
  /** De quelle roche elle est faite : celle de la case derrière le seuil. */
  private rocheEn(etat: EtatJeu, q: Vec & { angle: number }): Roche {
    const carte = carteDe(etat)!;
    return ROCHES[carte.varietes[Math.floor(q.y - Math.sin(q.angle) * 0.5) * carte.cote + Math.floor(q.x - Math.cos(q.angle) * 0.5)]!] ?? 'granit';
  }

  // ───────────── Un étage, prêt à peindre ─────────────

  private vueDe(n: number): VueEtage | undefined {
    return this.etages.vue?.etages.find((q) => q.n === n);
  }
  /** Puits qui descendent de cet étage, et pieds des échelles qui y arrivent ; ceux que l'on creuse encore aussi. */
  private puitsDe(n: number): PuitsMine[] {
    const milieu = (c: Vec): Vec => ({ x: c.x + 0.5, y: c.y + 0.5 });
    const [ici, dessus] = [this.vueDe(n), this.vueDe(n + 1)];
    const chantiers = (v: VueEtage | undefined): (Vec & { part: number })[] => (v?.chantiers ?? []).flatMap((c) => { const ou = c.front ?? c.reste[0]; return c.genre === 'puits' && ou ? [{ x: ou.x, y: ou.y, part: Math.min(0.99, c.part) }] : []; });
    return [
      ...(ici?.puits ?? []).map((p): PuitsMine => ({ ...milieu(p), sens: 'descend' })),
      ...(ici?.echelles ?? []).map((p): PuitsMine => ({ ...milieu(p), sens: 'arrive' })),
      ...chantiers(ici).map((p): PuitsMine => ({ ...milieu(p), sens: 'descend', part: p.part })),
      // On creuse au-dessus : il tombe des gravats, si la galerie d'en dessous passe déjà là.
      ...(n < -1 ? chantiers(dessus) : []).filter((p) => ici?.galeries.some((c) => c.x === p.x && c.y === p.y)).map((p): PuitsMine => ({ ...milieu(p), sens: 'arrive', part: p.part })),
    ];
  }
  private filonsDe(n: number): FilonVu[] {
    const siens = (this.vueDe(n)?.filons ?? []).map((f): FilonVu => ({ ressource: f.ressource, x: (f.mur ?? f).x, y: (f.mur ?? f).y, rayon: RAYON_FILON, richesse: n === -1 ? 'bon' : 'riche', reste: f.reste / f.taille }));
    // Au premier étage, les gisements que la carte y a gardés, sauf où un filon ouvert en dit plus.
    return n === -1 ? [...this.lu.filons.filter((g) => !siens.some((f) => Math.hypot(f.x - g.x, f.y - g.y) < g.rayon)), ...siens] : siens;
  }
  private rocheDe(n: number, puits: readonly PuitsMine[]): { roche: VueRoche; lampes: EtageMontre['lampes'] } {
    if (n === -1) return { roche: this.base.roche!, lampes: [] };
    const v = this.vueDe(n);
    const { etais, lampes } = soutenementsEtage(v?.galeries ?? [], n, puits);
    const projets = (v?.chantiers ?? []).filter((c) => c.genre === 'galerie').map((c) => {
      // Des heures du chantier entier, la part de la case attaquée.
      const total = this.totaux.get(c.id) ?? c.reste.length;
      const part = Math.max(0, Math.min(0.99, c.part * total - (total - c.reste.length)));
      return { id: c.id, forme: 'galerie' as const, reste: c.reste, ...(c.front && { front: { ...c.front, part } }) };
    });
    return { roche: { carriere: null, galeries: v?.galeries ?? [], etais, bouches: [], demeures: [], projets }, lampes };
  }
  private montrer(n: number): EtageMontre {
    const puits = this.puitsDe(n);
    const f = this.filonsDe(n);
    const [v, au] = [this.vueDe(n), n < -1 ? this.vueDe(n + 1) : undefined];
    // Ce qui se voit : les filons par huitièmes, les chantiers par quarts.
    const cle = JSON.stringify([puits.map((p) => [p.x, p.y, p.sens, Math.floor((p.part ?? 1) * 4)]), f.map((q) => [q.x, q.y, q.ressource, Math.ceil((q.reste ?? 1) * 8)]),
      n === -1 ? 0 : (v?.chantiers ?? []).map((c) => [c.reste.length, Math.floor(c.part * 40)]), au ? [au.puits, au.chantiers.length] : 0]);
    const la = this.montres.get(n);
    if (la && la.cle === cle && la.de === v?.galeries && la.roche === this.base.roche) return la.m;
    const dessus = au && { n: n + 1, puits: this.puitsDe(n + 1).filter((p) => p.sens === 'descend') };
    const m: EtageMontre = { n, ...this.rocheDe(n, puits), filons: f, puits, dessus: dessus ? { ...dessus, roche: { ...this.rocheDe(n + 1, dessus.puits).roche, projets: [] } } : null };
    this.montres.set(n, { cle, roche: this.base.roche!, de: v?.galeries, m });
    return m;
  }

  // ───────────── Qui l'on voit ─────────────

  /** Le réglage des étages est allumé. */
  get allumee(): boolean {
    return this.etages.vue !== null;
  }

  /** Dans une galerie ou une demeure creusée, au premier étage. */
  sous(p: Vec): boolean {
    return this.dedans.cases.size > 0 && this.dedans.cases.has(`${Math.floor(p.x)},${Math.floor(p.y)}`);
  }
  /** L'étage de quelqu'un ou d'un tas : comme `lireEtages(etat).ou`, sans relire. */
  etageDe(p: Place): number {
    return p.etage !== undefined && p.etage < -1 ? p.etage : this.sous(p) ? -1 : 0;
  }
  /** Quelqu'un, une bête, un tas : à un autre étage, ou caché par la montagne fermée. */
  cache(p: Place, etage = this.etage): boolean {
    const la = this.etageDe(p);
    return etage !== null ? la !== etage : la < -1 || (la === -1 && !this.vue?.ouvert);
  }
  /** Une chose posée : au premier étage, on voit aussi le pays devant l'entrée, mais rien de ce que porte la montagne. */
  absente(p: Place): boolean {
    return this.etage === -1 ? this.etageDe(p) < -1 : this.cache(p);
  }
}
const paysDe = (etat: EtatJeu): string => `${etat.carte?.graine}/${etat.carte?.taille}`;
