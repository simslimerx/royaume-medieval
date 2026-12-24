import { type Devis, type ResultatDetaille, agrandirTerrain, casesDuPinceau, debroussailler, devisDebroussaillage, devisTerrain, estAMoi, rendreTerrain } from '../../../modele';
import type { Vec } from '../../../rendu/contrat';
import { recolteActive } from '../../../simulation';
import type { EtatJeu } from '../../contrat';

/** Le pinceau du terrain : on peint des cases d'un mètre, on voit ce qu'elles donneraient, puis on valide le tout. */

export type Travail = 'agrandir' | 'rendre' | 'debroussailler';
export const TRAVAUX: readonly Travail[] = ['agrandir', 'rendre', 'debroussailler'];
/** Largeurs du pinceau, en mètres. */
export const LARGEURS_PINCEAU = [1, 3, 7] as const;

type Cases = Devis['acceptees'];
export interface ApercuZone {
  acceptees: Cases;
  refusees: Cases;
  /** Une ligne de mesure, et une phrase quand quelque chose ne va pas. */
  resume: string;
  raison?: string;
  /** Vrai si Valider ferait quelque chose. */
  possible: boolean;
}

const nombre = (n: number): string => n.toLocaleString('fr-FR').replace(/\u202f/g, '\u00a0');
export const texteSurface = (n: number): string => `${nombre(n)}\u00a0m²`;
/** Milieu de la case touchée : un pinceau de 3 m en couvre alors toujours trois de large. */
const auMilieu = (p: Vec): Vec => ({ x: Math.floor(p.x) + 0.5, y: Math.floor(p.y) + 0.5 });
const RIEN: ApercuZone = { acceptees: [], refusees: [], resume: '', possible: false };

export class Pinceau {
  travail: Travail = 'agrandir';
  largeur: (typeof LARGEURS_PINCEAU)[number] = 3;
  gomme = false;
  /** Où se trouve le pinceau (m) : sous le doigt pendant qu'il peint, sous la souris le reste du temps. */
  ici: Vec | null = null;
  /** Augmente dès que la zone peinte ou son devis change. */
  version = 0;
  apercu: ApercuZone = RIEN;
  private readonly peintes = new Set<number>();
  /** Un trait : les cases qu'il a ajoutées ou effacées. */
  private traits: { cases: number[]; gomme: boolean }[] = [];
  private encours: { cases: number[]; gomme: boolean } | null = null;
  private devisDe: { etat: EtatJeu; travail: Travail } | null = null;
  private change = false;
  private repos = 0;

  get vide(): boolean {
    return !this.peintes.size;
  }
  get peutReculer(): boolean {
    return this.traits.length > 0;
  }

  choisirTravail(t: Travail): void {
    if (t === this.travail) return;
    this.travail = t;
    this.gomme = false;
    this.vider();
  }
  largeurSuivante(): void {
    this.largeur = LARGEURS_PINCEAU[(LARGEURS_PINCEAU.indexOf(this.largeur) + 1) % LARGEURS_PINCEAU.length]!;
    this.version++;
  }

  commencer(): void {
    this.encours = { cases: [], gomme: this.gomme };
  }
  /** Passe le pinceau de `a` à `b` (m). */
  passer(etat: EtatJeu, a: Vec, b: Vec): void {
    const t = this.encours;
    if (!t) return;
    this.ici = b;
    this.version++;
    const { largeur } = etat.terrain;
    for (const c of casesDuPinceau(etat, [auMilieu(a), auMilieu(b)], this.largeur / 2)) {
      const k = c.y * largeur + c.x;
      // Ce qui ne change rien ne se peint pas : son propre terrain quand on agrandit, celui des autres sinon.
      if (!t.gomme && estAMoi(etat, c.x, c.y) === (this.travail === 'agrandir')) continue;
      if (t.gomme ? !this.peintes.delete(k) : this.peintes.has(k)) continue;
      if (!t.gomme) this.peintes.add(k);
      t.cases.push(k);
      this.change = true;
    }
  }
  finirTrait(garder: boolean): void {
    const t = this.encours;
    this.encours = null;
    if (!t?.cases.length) return;
    if (garder) this.traits.push(t);
    else this.defaire(t);
  }
  private defaire(t: { cases: number[]; gomme: boolean }): void {
    for (const k of t.cases) if (t.gomme) this.peintes.add(k);
    else this.peintes.delete(k);
    this.change = true;
    this.version++;
  }
  /** Efface le dernier trait. Faux s'il n'y en a pas. */
  reculer(): boolean {
    const t = this.traits.pop();
    if (t) this.defaire(t);
    return !!t;
  }
  vider(): void {
    this.encours = null;
    this.traits = [];
    this.peintes.clear();
    this.change = true;
    this.version++;
  }

  /** Les cases peintes. */
  zone(etat: EtatJeu): Cases {
    return this.cases(etat.terrain.largeur);
  }
  private cases(largeur: number): Cases {
    return [...this.peintes].map((k) => ({ x: k % largeur, y: Math.floor(k / largeur) }));
  }

  /** Refait le devis s'il le faut. `dt` : une très grande zone ne le refait pas à chaque image. */
  suivre(etat: EtatJeu, dt = Infinity): void {
    this.repos -= dt;
    const pareil = !this.change && this.devisDe?.travail === this.travail && memeTerrain(this.devisDe.etat, etat);
    if (pareil || (this.repos > 0 && this.encours)) return;
    const debut = performance.now();
    this.change = false;
    this.devisDe = { etat, travail: this.travail };
    this.apercu = this.vide ? RIEN : this.evaluer(etat, this.cases(etat.terrain.largeur));
    this.version++;
    this.repos = (Math.min(200, 4 * (performance.now() - debut)) - 16) / 1000;
  }

  private evaluer(etat: EtatJeu, cases: Cases): ApercuZone {
    if (this.travail === 'agrandir') {
      const d = devisTerrain(etat, cases);
      const n = d.acceptees.length;
      return { ...d, possible: n > 0, resume: n ? `+${texteSurface(n)} · ${nombre(d.prix)}\u00a0pièce${d.prix > 1 ? 's' : ''}, gratuit pour l’instant` : 'Rien à ajouter ici' };
    }
    if (this.travail === 'rendre') {
      const r = rendreTerrain(etat, cases);
      return r.ok
        ? { acceptees: cases, refusees: [], possible: true, resume: `${texteSurface(cases.length)} à rendre` }
        : { acceptees: [], refusees: cases, possible: false, resume: `${texteSurface(cases.length)} : impossible`, raison: r.raison };
    }
    const { buissons: n } = devisDebroussaillage(etat, cases);
    return { acceptees: cases, refusees: [], possible: n > 0, resume: n ? `${nombre(n)} buisson${n > 1 ? 's' : ''} à couper${recolteActive(etat) ? '' : ', gratuit pour l’instant'}` : 'Aucun buisson dans cette zone' };
  }

  /** Ce que donnerait Valider maintenant. */
  resultat(etat: EtatJeu): ResultatDetaille {
    const cases = this.cases(etat.terrain.largeur);
    return this.travail === 'agrandir' ? agrandirTerrain(etat, cases) : this.travail === 'rendre' ? rendreTerrain(etat, cases) : debroussailler(etat, cases);
  }
}

/** Rien de ce qui compte pour le devis n'a bougé (l'heure, elle, change à chaque image). */
const memeTerrain = (a: EtatJeu, b: EtatJeu): boolean => a.carte === b.carte && a.maisons === b.maisons && a.exterieurs === b.exterieurs && a.traces === b.traces && a.meubles === b.meubles;

/** Rond du pinceau, à montrer sous le doigt ou la souris. */
export function rondPinceau(p: Pinceau): Vec[] {
  const { ici } = p;
  if (!ici) return [];
  const r = Math.max(0.5, p.largeur / 2);
  return Array.from({ length: 28 }, (_, i) => ({ x: ici.x + Math.cos((i * Math.PI) / 14) * r, y: ici.y + Math.sin((i * Math.PI) / 14) * r }));
}
