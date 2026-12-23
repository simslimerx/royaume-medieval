import { type Demande, type Livraison, fabriquer } from './atelier';
import Ouvrier from './ouvrier?worker&inline';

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
  private readonly enCours = new Set<string>();
  private readonly rates = new Map<string, string>();
  private readonly arrivees: Livraison[] = [];
  /** Clés livrées que le moteur n'a pas encore rangées : elles ne sont plus en cours, mais les redemander ferait double emploi. */
  private readonly aRanger = new Set<string>();
  /** Temps moyen d'une fabrication, ms (pour le diagnostic). */
  msMoyen = 0;
  /** Sans ouvrier (navigateur ancien) : l'atelier travaille dans la page, une demande par image. */
  private local: ((d: Demande) => Livraison) | null = null;

  constructor(nombre = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 4) - 2)), sansOuvrier = false) {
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
  get erreurs(): string[] {
    return [...this.rates.values()];
  }

  private embaucher(): void {
    const w = new Ouvrier();
    const o = { w, enVol: 0, pret: false };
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

  private passerEnLocal(): void {
    for (const { w } of this.ouvriers.splice(0)) w.terminate();
    this.enCours.clear();
    this.local = fabriquer;
  }

  private recevoir(l: Livraison): void {
    this.enCours.delete(l.cle);
    this.msMoyen += (l.ms - this.msMoyen) * 0.1;
    if (l.erreur) {
      // On ne redemande pas ce qui échoue : l'objet reste invisible, le jeu continue.
      this.rates.set(l.cle, l.erreur);
      console.error(`Moteur, fabrication ratée : ${l.erreur}`);
    } else {
      this.arrivees.push(l);
      this.aRanger.add(l.cle);
    }
  }

  /** Livraisons qui attendent d'être rangées. */
  get livrees(): number {
    return this.arrivees.length;
  }

  /** Prend la plus ancienne livraison ; le moteur la range aussitôt. */
  prendre(): Livraison | undefined {
    const l = this.arrivees.shift();
    if (l) this.aRanger.delete(l.cle);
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

  vouloir(cle: string, priorite: number, creer: () => Demande): void {
    if (this.enCours.has(cle) || this.aRanger.has(cle) || this.rates.has(cle)) return;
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
        this.attente.delete(s[0]);
        this.enCours.add(s[0]);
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
    for (const { w } of this.ouvriers.splice(0)) w.terminate();
    this.attente.clear();
    this.arrivees.length = 0;
    this.aRanger.clear();
    this.local = null;
  }
}
