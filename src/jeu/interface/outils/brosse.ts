import { SOLS } from '../../../donnees/materiaux';
import { type Case, type DevisSol, PINCEAUX_SOL, RAISONS_SOL, type ResultatDetaille, SANS_SOL, casesPinceauSol, changerSol, devisSol, gommerSol, lieuSous, peindreSol, pieceSous, remplirSol } from '../../../modele';
import type { Vec } from '../../../rendu/contrat';
import type { EtatJeu } from '../../contrat';
import type { Session } from '../session';
import type { GesteOutil } from './types';

/**
 * L'outil Sol. Dehors, le doigt peint, gomme ou remplit une cour : un trait, un pas d'annulation. Dans une maison, toucher une pièce
 * change tout son sol. Aucun élément de page ici : `calque.ts` montre le trait en cours.
 */

export type ModeSol = 'peindre' | 'gommer' | 'remplir';
export const MODES_SOL: readonly ModeSol[] = ['peindre', 'gommer', 'remplir'];

/** Un trait plus court, interrompu par un deuxième doigt, était le début d'un zoom (px). */
const TRAIT_VOULU = 70;
/** Dans cet outil, une pièce se change d'un toucher : la phrase du modèle parle de son menu. */
const PIECE = 'Pour une pièce, touche-la : tout son sol change.';
const PIECE_GOMME = 'Le sol d’une pièce se change, il ne s’efface pas.';
const dire = (raison: string): string => (raison === RAISONS_SOL.piece ? PIECE : raison);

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
    for (const c of casesPinceauSol(this.base, [a, b], this.largeur)) this.cases.set(`${c.x},${c.y}`, c);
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
  oublier(): void {
    this.base = null;
    this.cases.clear();
    this.devis = null;
    this.change = false;
    this.version++;
  }
}

/** Pièce couverte, avec un sol, sous ce point. Sous une halle, on peint comme dehors. */
function pieceEn(s: Session, p: Vec): { maisonId: string; pieceId: string } | null {
  const lieu = pieceSous(s.partie.etat, p);
  return lieu && lieu.piece.sol !== SANS_SOL ? { maisonId: lieu.maison.id, pieceId: lieu.piece.id } : null;
}

/** Applique le résultat d'un trait : un pas d'annulation, une phrase si besoin. */
function appliquer(s: Session, r: ResultatDetaille, base: EtatJeu): void {
  if (!r.ok) {
    s.avis(dire(r.raison), 'limite');
    return s.vibrer(22);
  }
  if (s.partie.valider(r.etat, base)) s.vibrer(8);
  if (r.avis) s.avis(dire(r.avis));
  s.version++;
}

export function toucherSol(s: Session, ecran: Vec): void {
  const { brosse: b } = s;
  if (s.tiroir) s.ouvrir(null);
  const p = s.camera.versMonde(ecran);
  const { etat } = s.partie;
  const piece = pieceEn(s, p);
  if (piece) {
    if (b.mode === 'gommer' && lieuSous(etat, p) === 'halle') return appliquer(s, changerSol(etat, piece.maisonId, piece.pieceId, SANS_SOL), etat);
    if (b.mode === 'gommer') return s.avis(PIECE_GOMME, 'limite');
    return appliquer(s, changerSol(etat, piece.maisonId, piece.pieceId, b.sol), etat);
  }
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
  const r = b.resultat();
  b.oublier();
  // Au doigt, le rond ne reste pas sur la carte.
  if (!s.souris) b.ici = null;
  if (r?.ok && r.etat === base && b.mode === 'gommer') s.avis(RAISONS_SOL.vide);
  else if (r) appliquer(s, r, base);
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

const CONSIGNES: Record<ModeSol, string> = { peindre: 'glisse pour peindre, ou touche une pièce.', gommer: 'Glisse pour effacer le sol peint dehors.', remplir: 'touche une cour fermée, ou une pièce.' };
/** Ce que dit le bandeau : quoi faire, puis la surface du trait en cours. */
export function consigneSol(b: Brosse): string {
  const nom = SOLS[b.sol]?.nom ?? 'Sol';
  if (!b.devis) return b.mode === 'gommer' ? CONSIGNES.gommer : `${nom} : ${CONSIGNES[b.mode]}`;
  return [b.mode === 'gommer' ? 'À effacer' : nom, ...mesuresSol(b.devis)].join(' · ');
}
