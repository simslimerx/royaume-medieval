import type { EtatJeu } from '../contrat';
import {
  type Historique, type Magasin, type PlanPersonnel, annuler, avancer, creerHistorique, deserialiser, deserialiserPlans, enregistrerPlan, etatInitial, peutAnnuler, peutRefaire,
  pousser, refaire, reglerHeure, reglerVitesse, serialiser, serialiserPlans, supprimerPlan,
} from '../../modele';

/** L'état de la partie, son historique et sa sauvegarde : la seule source de vérité de l'interface. */

export interface Rangement {
  partie: Pick<Magasin<EtatJeu>, 'sauver' | 'finir' | 'support'>;
  plans: Pick<Magasin<readonly PlanPersonnel[]>, 'sauver' | 'finir'>;
}

export class Partie {
  private h: Historique;
  /** Augmente à chaque changement autre que l'heure qui passe. */
  version = 0;
  plans: readonly PlanPersonnel[] = [];
  /** Faux tant que le joueur n'a pas décidé du sort d'une sauvegarde illisible : rien n'est écrit. */
  ecritureAutorisee = true;
  private readonly abonnes: (() => void)[] = [];

  constructor(etat: EtatJeu = etatInitial(1), private rangement: Rangement | null = null) {
    this.h = creerHistorique(etat);
  }

  get etat(): EtatJeu {
    return this.h.present;
  }
  get peutAnnuler(): boolean {
    return peutAnnuler(this.h);
  }
  get peutRefaire(): boolean {
    return peutRefaire(this.h);
  }
  get vide(): boolean {
    const { maisons, meubles, exterieurs, traces } = this.etat;
    return !maisons.length && !meubles.length && !exterieurs.length && !traces.length;
  }

  ecouter(f: () => void): void {
    this.abonnes.push(f);
  }

  /** Enregistre le résultat d'une action : UN pas d'annulation. Rien si l'état n'a pas changé. Vrai si un pas est né. */
  valider(etat: EtatJeu): boolean {
    const avant = this.h;
    // L'heure a pu avancer pendant le geste : c'est la nôtre qui compte.
    if (etat !== avant.present) this.h = pousser(avant, { ...etat, horloge: avant.present.horloge });
    if (this.h.passe === avant.passe) {
      this.h = avant;
      return false;
    }
    this.changer();
    return true;
  }
  annuler(): void {
    if (!this.peutAnnuler) return;
    this.h = annuler(this.h);
    this.changer();
  }
  refaire(): void {
    if (!this.peutRefaire) return;
    this.h = refaire(this.h);
    this.changer();
  }

  /** Remplace toute la partie (chargement, nouveau terrain) ; l’historique repart de zéro. */
  remplacer(etat: EtatJeu): void {
    this.h = creerHistorique(etat);
    this.changer();
  }

  /** Le temps passe : ni pas d'annulation, ni sauvegarde. */
  avancer(dt: number): void {
    this.h = pousser(this.h, avancer(this.h.present, dt));
  }
  reglerHeure(heure: number): void {
    const r = reglerHeure(this.etat, heure);
    if (r.ok) this.h = pousser(this.h, r.etat);
    this.changer();
  }
  reglerVitesse(v: number): void {
    const r = reglerVitesse(this.etat, v);
    if (r.ok) this.h = pousser(this.h, r.etat);
    this.changer();
  }

  enregistrerPlan(maisonId: string, nom: string): string | null {
    const r = enregistrerPlan(this.plans, this.etat, maisonId, nom);
    if (!r.ok) return r.raison;
    this.changerPlans(r.plans);
    return null;
  }
  supprimerPlan(id: string): void {
    this.changerPlans(supprimerPlan(this.plans, id));
  }
  private changerPlans(plans: readonly PlanPersonnel[]): void {
    this.plans = plans;
    if (this.ecritureAutorisee) void this.rangement?.plans.sauver(plans);
    this.changer();
  }

  private changer(): void {
    this.version++;
    this.sauver();
    for (const f of this.abonnes) f();
  }
  sauver(): void {
    if (this.ecritureAutorisee) void this.rangement?.partie.sauver(this.etat);
  }
  /** Écrit tout de suite : la page se cache. */
  finir(): void {
    if (!this.ecritureAutorisee || !this.rangement) return;
    this.sauver();
    void this.rangement.partie.finir();
    void this.rangement.plans.finir();
  }

  /** Partie et plans en un seul texte, pour l'instantané d'une page republiée. */
  instantane(): string {
    return JSON.stringify({ partie: serialiser(this.etat), plans: serialiserPlans(this.plans) });
  }
}

/** Relit un instantané ; null s'il ne contient pas de partie lisible. */
export function lireInstantane(donnees: unknown): { etat: EtatJeu; plans: readonly PlanPersonnel[] | null } | null {
  try {
    const b = (typeof donnees === 'string' ? JSON.parse(donnees) : donnees) as { partie?: unknown; plans?: unknown } | null;
    if (typeof b?.partie !== 'string') return null;
    const r = deserialiser(b.partie);
    if (!r.ok) return null;
    const p = typeof b.plans === 'string' ? deserialiserPlans(b.plans) : null;
    return { etat: r.etat, plans: p?.ok ? p.valeur : null };
  } catch {
    return null;
  }
}
