import type { Carte } from '../../carte/contrat';
import { type Gue, guesDe } from '../../carte/gues';
import { type Demande, type Livraison, fabriquer, poserCarte } from './atelier';
import { embaucher, enService, nombreOuvriers } from './equipe';

/**
 * Le chantier distribue les demandes aux ouvriers, les plus urgentes d'abord.
 * Le moteur redit à CHAQUE image tout ce qui lui manque : une demande devenue inutile
 * (la caméra est partie ailleurs) n'est simplement pas redite, donc jamais exécutée.
 */

/**
 * 0 passe avant tout. `ouverture` : l'intérieur d'une maison dont le joueur attend que le toit s'ouvre ;
 * `dessous` : l'intérieur d'une maison fermée, au cas où.
 */
export const PRIORITE = { geste: 0, ouverture: 0.5, visible: 1, sol: 2, nettete: 3, dessous: 4, phases: 5, avance: 6 } as const;

interface Attente {
  priorite: number;
  creer: () => Demande;
}

const EN_VOL_MAX = 2;

export class Chantier {
  private readonly ouvriers: { w: Worker; enVol: number; pret: boolean }[] = [];
  private attente = new Map<string, Attente>();
  /** Demandes parties chez un ouvrier, avec leur priorité. */
  private readonly enCours = new Map<string, number>();
  private readonly rates = new Map<string, string>();
  private readonly arrivees: Livraison[] = [];
  /** Clés livrées que le moteur n'a pas encore rangées, avec leur priorité : elles ne sont plus en cours, mais les redemander ferait double emploi. */
  private readonly aRanger = new Map<string, number>();
  /** Temps moyen d'une fabrication, ms (pour le diagnostic). */
  msMoyen = 0;
  /** Sans ouvrier (navigateur ancien) : l'atelier travaille dans la page, une demande par image. */
  private local: ((d: Demande) => Livraison) | null = null;

  constructor(nombre = nombreOuvriers(), sansOuvrier = false) {
    enService.add(this);
    try {
      if (sansOuvrier || typeof OffscreenCanvas === 'undefined' || !new OffscreenCanvas(1, 1).getContext('2d')) throw new Error('pas de canevas hors écran');
      for (let i = 0; i < nombre; i++) this.embaucher();
    } catch {
      this.passerEnLocal();
    }
  }

  get nombreOuvriers(): number {
    return this.ouvriers.length;
  }
  get enAttente(): number {
    return this.attente.size + this.enCours.size;
  }
  /** Reste-t-il une demande plus pressée que `priorite` ? */
  attend(priorite: number): boolean {
    for (const a of this.attente.values()) if (a.priorite < priorite) return true;
    for (const p of this.enCours.values()) if (p < priorite) return true;
    return false;
  }
  get erreurs(): string[] {
    return [...this.rates.values()];
  }

  private embaucher(): void {
    const { w, pret } = embaucher();
    const o = { w, enVol: 0, pret };
    w.onmessage = ({ data }: MessageEvent<Livraison | 'pret'>) => {
      if (data === 'pret') o.pret = true;
      else {
        o.enVol--;
        this.recevoir(data);
      }
      this.distribuer();
    };
    // Ouvrier qui ne démarre pas (page sous règles strictes) : la page fait le travail elle-même.
    w.onerror = () => {
      if (!o.pret) this.passerEnLocal();
    };
    this.ouvriers.push(o);
  }

  private carte: Carte | null = null;
  /** Gués de la carte. */
  gues: readonly Gue[] = [];

  /** Rien ne presse : les ouvriers s'échauffent. */
  chauffer(): void {
    for (const { w } of this.ouvriers) w.postMessage({ type: 'chauffer' });
  }

  /** Donne la carte à chaque ouvrier : ses tuiles se peignent chez eux. */
  poserCarte(carte: Carte): void {
    this.carte = carte;
    // Arrivés avec la carte (voir `chargerCarte`), puis redonnés tout faits. La page en a besoin aussi, pour les trajets.
    const gues = (this.gues = guesDe(carte));
    for (const { w } of this.ouvriers) w.postMessage({ type: 'carte', carte, gues });
    if (this.local) poserCarte(carte, gues);
  }

  private passerEnLocal(): void {
    if (this.carte) poserCarte(this.carte, this.gues);
    for (const { w } of this.ouvriers.splice(0)) w.terminate();
    this.enCours.clear();
    this.local = fabriquer;
  }

  private recevoir(l: Livraison): void {
    const priorite = this.enCours.get(l.cle) ?? 0;
    this.enCours.delete(l.cle);
    this.msMoyen += (l.ms - this.msMoyen) * 0.1;
    if (l.erreur) {
      // On ne redemande pas ce qui échoue : l'objet reste invisible, le jeu continue.
      this.rates.set(l.cle, l.erreur);
      console.error(`Moteur, fabrication ratée : ${l.erreur}`);
    } else {
      this.arrivees.push(l);
      this.aRanger.set(l.cle, priorite);
      this.classer(l.cle, priorite);
    }
  }

  /** Livraisons qui attendent d'être rangées. */
  get livrees(): number {
    return this.arrivees.length;
  }

  /** Livraisons attendues à l'écran, encore à ranger : les préparatifs d'avance ne comptent pas. */
  private readonly pressees = new Set<string>();
  get attendues(): number {
    return this.pressees.size;
  }

  /** De même, avec celles des abords : un bloc à cheval sur le bord de l'écran les attend. Seuls les préparatifs d'avance n'y sont pas. */
  private readonly utiles = new Set<string>();
  get proches(): number {
    return this.utiles.size;
  }
  private classer(cle: string, priorite: number): void {
    if (priorite < PRIORITE.nettete + 0.3) this.pressees.add(cle);
    if (priorite < PRIORITE.phases) this.utiles.add(cle);
  }

  /**
   * Prend la livraison la plus pressée, la plus ancienne d'abord à égalité ; le moteur la range aussitôt. Un appareil chargé n'en range qu'une ou deux par
   * image : dans l'ordre d'arrivée, les meubles d'un toit que l'on ouvre attendaient derrière cent préparatifs lointains, parfois trente secondes.
   */
  prendre(): Livraison | undefined {
    let n = 0;
    let mieux = Infinity;
    for (const [i, q] of this.arrivees.entries()) {
      const p = this.aRanger.get(q.cle) ?? 0;
      if (p < mieux) [n, mieux] = [i, p];
    }
    const [l] = this.arrivees.splice(n, 1);
    if (l) {
      this.aRanger.delete(l.cle);
      this.pressees.delete(l.cle);
      this.utiles.delete(l.cle);
    }
    return l;
  }

  aRate(cle: string): boolean {
    return this.rates.has(cle);
  }

  estEnCours(cle: string): boolean {
    return this.enCours.has(cle);
  }

  /** À appeler au début d'une image : oublie les demandes de l'image précédente. */
  nouvelleListe(): void {
    this.attente = new Map();
  }

  /** Au-delà de cette priorité, on ne demande plus rien (voir `Moteur.monter`). */
  seuil = Infinity;
  vouloir(cle: string, priorite: number, creer: () => Demande): void {
    if (priorite > this.seuil) return;
    const parti = this.enCours.get(cle);
    // Commencé d'avance, et maintenant attendu à l'écran : son arrivée comptera.
    if (parti !== undefined && parti > priorite) this.enCours.set(cle, priorite);
    const livree = this.aRanger.get(cle);
    if (livree !== undefined) {
      this.classer(cle, priorite);
      if (priorite < livree) this.aRanger.set(cle, priorite);
    }
    if (parti !== undefined || livree !== undefined || this.rates.has(cle)) return;
    const deja = this.attente.get(cle);
    if (!deja || deja.priorite > priorite) this.attente.set(cle, { priorite, creer });
  }

  /** Retire une demande que rien n'a encore commencée. */
  retirer(cle: string): void {
    this.attente.delete(cle);
  }

  private suivante(): [string, Attente] | null {
    let meilleure: [string, Attente] | null = null;
    for (const e of this.attente) if (!meilleure || e[1].priorite < meilleure[1].priorite) meilleure = e;
    return meilleure;
  }

  /** À appeler en fin d'image. */
  distribuer(): void {
    // Un seul travail de fond à la fois par ouvrier : le geste suivant n'attend jamais derrière deux corvées.
    for (let place = 0; place < EN_VOL_MAX; place++) {
      for (const o of this.ouvriers) {
        if (!o.pret || o.enVol > place) continue;
        const s = this.suivante();
        if (!s) return;
        // Le travail de fond ne prend jamais la seconde place : ce qu'on attend à l'écran passerait derrière.
        if (place > 0 && s[1].priorite > PRIORITE.nettete + 0.3) return;
        this.attente.delete(s[0]);
        this.enCours.set(s[0], s[1].priorite);
        o.enVol++;
        o.w.postMessage(s[1].creer());
      }
    }
  }

  /** Sans ouvrier seulement : fabrique jusqu'à épuiser `budget` millisecondes. */
  travaillerIci(budget: number): void {
    if (!this.local) return;
    const debut = performance.now();
    do {
      const s = this.suivante();
      if (!s) return;
      this.attente.delete(s[0]);
      try {
        this.recevoir(this.local(s[1].creer()));
      } catch (e) {
        this.recevoir({ cle: s[0], images: [], ms: 0, erreur: String(e) });
      }
    } while (performance.now() - debut < budget);
  }

  detruire(): void {
    enService.delete(this);
    for (const { w } of this.ouvriers.splice(0)) w.terminate();
    this.attente.clear();
    this.arrivees.length = 0;
    this.aRanger.clear();
    this.local = null;
  }
}
