import { SOLS } from '../../../donnees/materiaux';
import { type Case, type DevisSol, PINCEAUX_SOL, RAISONS_SOL, type ResultatDetaille, casesPinceauSol, devisSol, gommerSol, peindreSol, remplirSol } from '../../../modele';
import type { Vec } from '../../../rendu/contrat';
import type { EtatJeu } from '../../contrat';
import type { Session } from '../session';
import type { GesteOutil } from './types';

/**
 * L'outil Sol : le doigt peint ou gomme, dedans comme dehors, et le pinceau s'arrête aux murs ; un trait, un pas d'annulation. Remplir
 * couvre une cour fermée, ou change tout le sol d'une pièce. Aucun élément de page ici : `calque.ts` montre le trait en cours.
 */

export type ModeSol = 'peindre' | 'gommer' | 'remplir';
export const MODES_SOL: readonly ModeSol[] = ['peindre', 'gommer', 'remplir'];

/** Temps gardé au plus à un trait fini, si le moteur n'arrive pas à être prêt (ms). */
const RESTE_MAX = 3000;

/** Un trait plus court, interrompu par un deuxième doigt, était le début d'un zoom (px). */
const TRAIT_VOULU = 70;

const nombre = (n: number): string => n.toLocaleString('fr-FR', { maximumFractionDigits: 1 }).replace(/\u202f/g, '\u00a0');
/** Ce que donnerait le trait : une liste de mesures. Le prix (`devis.cout.total`) s'y ajoutera quand l'argent existera. */
export const mesuresSol = (d: Pick<DevisSol, 'surface'>): string[] => [`${nombre(d.surface)}\u00a0m²`];

export class Brosse {
  mode: ModeSol = 'peindre';
  largeur: (typeof PINCEAUX_SOL)[number] = 1;
  /** Dernier sol choisi. */
  sol = 'gravier';
  /** Où se trouve le pinceau (m) : sous le doigt qui peint, ou sous la souris. */
  ici: Vec | null = null;
  /** Ce que donnerait le trait en cours, ou null s'il n'y en a pas. */
  devis: DevisSol | null = null;
  /** Augmente quand le dessin doit être refait. */
  version = 0;
  /** Traits finis, montrés tels quels tant que le moteur n'a pas peint leur sol : sans eux, l'herbe reviendrait un instant. */
  restes: { mode: ModeSol; sol: string; cases: readonly Case[] }[] = [];
  private attendu: { dallages: unknown; maisons: unknown; fin: number } | null = null;
  private base: EtatJeu | null = null;
  private readonly cases = new Map<string, Case>();
  private change = false;
  private repos = 0;

  largeurSuivante(): void {
    this.largeur = PINCEAUX_SOL[(PINCEAUX_SOL.indexOf(this.largeur) + 1) % PINCEAUX_SOL.length]!;
    this.version++;
  }
  /** La souris passe ici, ou s'en va. */
  survoler(p: Vec | null): void {
    if (!p && !this.ici) return;
    this.ici = p;
    this.version++;
  }

  commencer(base: EtatJeu): void {
    this.base = base;
    this.cases.clear();
    this.devis = null;
    this.repos = 0;
  }
  passer(a: Vec, b: Vec): void {
    if (!this.base) return;
    this.ici = b;
    for (const c of casesPinceauSol(this.base, [a, b], this.largeur)) this.cases.set(`${c.x},${c.y},${c.lieu ?? ''}`, c);
    this.change = true;
    this.version++;
  }
  /** Refait le devis du trait ; une très grande surface ne le refait pas à chaque image. */
  suivre(dt = Infinity): void {
    this.repos -= dt;
    if (!this.change || !this.base || this.repos > 0) return;
    const debut = performance.now();
    this.change = false;
    this.devis = devisSol(this.base, this.cases.values(), this.mode === 'gommer' ? null : this.sol);
    this.version++;
    this.repos = (Math.min(200, 4 * (performance.now() - debut)) - 16) / 1000;
  }
  resultat(): ResultatDetaille | null {
    const { base } = this;
    if (!base) return null;
    return this.mode === 'gommer' ? gommerSol(base, this.cases.values()) : peindreSol(base, this.cases.values(), this.sol);
  }
  /** Le trait est entré dans la partie : il reste montré. */
  laisser(etat: EtatJeu, cases: readonly Case[], t: number): void {
    this.restes.push({ mode: this.mode, sol: this.sol, cases });
    this.attendu = { dallages: etat.dallages, maisons: etat.maisons, fin: t + RESTE_MAX };
    this.version++;
  }
  /** Après chaque dessin du moteur : les traits finis s'en vont dès qu'il est prêt, ou si leur sol a encore changé (Annuler). */
  quitter(etat: EtatJeu, pret: () => boolean, t: number): void {
    const a = this.attendu;
    if (!a || (etat.dallages === a.dallages && etat.maisons === a.maisons && t < a.fin && !pret())) return;
    this.restes = [];
    this.attendu = null;
    this.version++;
  }
  oublier(): void {
    this.base = null;
    this.cases.clear();
    this.devis = null;
    this.change = false;
    this.version++;
  }
}

/** Applique le résultat d'un trait : un pas d'annulation, une phrase si besoin. */
function appliquer(s: Session, r: ResultatDetaille, base: EtatJeu): void {
  if (!r.ok) {
    s.avis(r.raison, 'limite');
    return s.vibrer(22);
  }
  if (s.partie.valider(r.etat, base)) s.vibrer(8);
  if (r.avis) s.avis(r.avis);
  s.version++;
}

export function toucherSol(s: Session, ecran: Vec): void {
  const { brosse: b } = s;
  if (s.tiroir) s.ouvrir(null);
  const p = s.camera.versMonde(ecran);
  const { etat } = s.partie;
  if (b.mode === 'remplir') return appliquer(s, remplirSol(etat, p, b.sol), etat);
  peindreTrait(s, () => b.passer(p, p));
}

/** Un trait complet : du début au pas d'annulation. */
function peindreTrait(s: Session, passer: () => void): void {
  s.brosse.commencer(s.partie.etat);
  passer();
  conclure(s, s.partie.etat);
}
function conclure(s: Session, base: EtatJeu): void {
  const { brosse: b } = s;
  b.suivre();
  const cases = b.devis?.acceptees ?? [];
  const r = b.resultat();
  b.oublier();
  // Au doigt, le rond ne reste pas sur la carte.
  if (!s.souris) b.ici = null;
  if (r?.ok && r.etat === base && b.mode === 'gommer') s.avis(RAISONS_SOL.vide);
  else if (r) {
    appliquer(s, r, base);
    if (r.ok && r.etat !== base) b.laisser(s.partie.etat, cases, performance.now());
  }
}

/** Le doigt glisse : il peint ou gomme. Pour remplir, il n'y a rien à glisser : la carte bouge. */
export function gesteSol(s: Session, depart: Vec): GesteOutil | null {
  const { brosse: b } = s;
  if (s.tiroir) s.ouvrir(null);
  if (b.mode === 'remplir') return null;
  const base = s.partie.etat;
  let dernier = s.camera.versMonde(depart);
  let parcouru = 0;
  b.commencer(base);
  b.passer(dernier, dernier);
  return {
    defile: true,
    get auDeuxieme(): 'annuler' | 'finir' {
      return parcouru < TRAIT_VOULU ? 'annuler' : 'finir';
    },
    bouger(doigt) {
      const p = s.camera.versMonde(doigt);
      parcouru += Math.hypot(p.x - dernier.x, p.y - dernier.y) * s.camera.vue.echelle;
      b.passer(dernier, p);
      dernier = p;
    },
    finir: () => conclure(s, base),
    annuler() {
      b.oublier();
      b.ici = null;
    },
  };
}

/** Rond du pinceau dans le monde. */
export function rondBrosse({ ici, largeur, mode }: Brosse): Vec[] {
  if (!ici || mode === 'remplir') return [];
  return Array.from({ length: 28 }, (_, i) => ({ x: ici.x + (Math.cos((i * Math.PI) / 14) * largeur) / 2, y: ici.y + (Math.sin((i * Math.PI) / 14) * largeur) / 2 }));
}

const CONSIGNES: Record<ModeSol, string> = { peindre: 'glisse pour peindre, dedans ou dehors.', gommer: 'Glisse pour effacer ce qui est peint.', remplir: 'touche une pièce ou une cour fermée.' };
/** Ce que dit le bandeau : quoi faire, puis la surface du trait en cours. */
export function consigneSol(b: Brosse): string {
  const nom = SOLS[b.sol]?.nom ?? 'Sol';
  if (!b.devis) return b.mode === 'gommer' ? CONSIGNES.gommer : `${nom} : ${CONSIGNES[b.mode]}`;
  return [b.mode === 'gommer' ? 'À effacer' : nom, ...mesuresSol(b.devis)].join(' · ');
}
