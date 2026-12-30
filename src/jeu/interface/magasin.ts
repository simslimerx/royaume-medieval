import { COTE_CARTE, type TailleCarte } from '../../carte/contrat';
import type { EtatJeu, Horloge } from '../contrat';
import {
  type Historique, type Magasin, type PlanPersonnel, annuler, creerHistorique, deserialiser, deserialiserPlans, enregistrerPlan, etatInitial, mettreEnMurs, passerLeTemps, peutAnnuler, peutRefaire,
  pousser, refaire, reglerHeure, reglerVitesse, serialiser, serialiserPlans, supprimerPlan,
} from '../../modele';
import { unir } from '../../modele/masque';
import { avancerPartie, oublierNoms, rendreNoms, suivreNumeros } from './lectures';
import { Souffle, minutesEntre } from './souffle';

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
  /** Vrai si la partie ne tient que dans la page : elle sera perdue en la fermant. */
  stockagePerdu = false;
  /** Faux tant que le joueur n'a pas décidé du sort d'une sauvegarde illisible : rien n'est écrit. */
  ecritureAutorisee = true;
  /** Un pays qu'on vient de créer : ses premiers lieux s'annoncent. */
  neuve = false;
  /** Un pays d'avant vient de recevoir la caravane du départ. */
  caravaneRecue = false;
  /** Nom du pays, ou null en Atelier. Il voyage avec la partie copiée. */
  nom: string | null = null;
  private readonly abonnes: (() => void)[] = [];

  constructor(etat: EtatJeu = etatInitial(1), private rangement: Rangement | null = null) {
    this.h = creerHistorique(mettreEnMurs(etat));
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
    const { maisons, enceintes = [], dallages = [], meubles, exterieurs, traces, simulation } = this.etat;
    // La caravane du départ est arrivée avec le joueur : il n'a encore rien bâti.
    const siens = exterieurs.filter((e) => e.id !== simulation?.caravane?.objetId);
    return !maisons.length && !enceintes.length && !dallages.length && !meubles.length && !siens.length && !traces.length;
  }

  ecouter(f: () => void): void {
    this.abonnes.push(f);
  }

  /**
   * Enregistre le résultat d'une action : UN pas d'annulation. Rien si l'état n'a pas changé. Vrai si un pas est né.
   * `base` : l'état d'où un geste est parti ; ce que la vie du jeu a changé depuis (portes, volets, gens) est gardé.
   */
  valider(nouveau: EtatJeu, base?: EtatJeu): boolean {
    const avant = this.h;
    // Un plan tout fait se pose encore en pièces : tout ce qui est gardé est fait de murs.
    const etat = mettreEnMurs(nouveau);
    if (!this.permis(base ?? avant.present, etat)) return false;
    // L'heure a pu avancer pendant le geste : c'est la nôtre qui compte.
    // Ce que l'on enlève ne fait pas changer le numéro des autres.
    if (etat !== avant.present) this.h = pousser(avant, oublierNoms(avant.present, suivreNumeros(avant.present, { ...etat, ...(base && base !== avant.present && vecuDepuis(etat, base, avant.present)), horloge: avant.present.horloge })));
    if (this.h.passe === avant.passe) {
      this.h = avant;
      return false;
    }
    this.gestes++;
    this.changer();
    return true;
  }
  /** Ce geste est-il permis ? La session y refuse ce qui toucherait à la terre d'une famille, et le dit. */
  permis: (avant: EtatJeu, apres: EtatJeu) => boolean = () => true;
  /** Gestes de construction validés depuis l'ouverture. */
  gestes = 0;
  /** Applique et sauvegarde ce qui n'est pas de la construction (ouvrir une porte, la barrer) : « Annuler » n'y touche pas. */
  vivre(etat: EtatJeu): void {
    if (etat === this.etat) return;
    this.h = passerLeTemps(this.h, { ...etat, horloge: this.etat.horloge });
    this.changer();
  }
  /** Terres achetées depuis l'ouverture : annuler l'achat rend le bon et les pièces, refaire les reprend. */
  private readonly achats = new Map<unknown, { avant: unknown; offerts: number; pieces: number }>();
  /** À appeler juste avant de valider un achat de terrain. */
  noterAchat(apres: EtatJeu): void {
    const [a, b] = [this.etat, apres];
    if (!a.simulation || !b.simulation || a.carte?.possede === b.carte?.possede) return;
    const [offerts, pieces] = [a.simulation.terrainOffert - b.simulation.terrainOffert, a.simulation.pieces - b.simulation.pieces];
    if (offerts || pieces) this.achats.set(b.carte?.possede, { avant: a.carte?.possede, offerts, pieces });
  }
  /** L'historique ne touche pas à la vie des gens, donc ni au bon ni aux pièces : on remet les comptes d'accord avec le terrain. */
  private solder(de: EtatJeu): void {
    const { etat } = this;
    const [p, q] = [de.carte?.possede, etat.carte?.possede];
    const rendu = this.achats.get(p);
    const repris = this.achats.get(q);
    const [achat, signe] = rendu?.avant === q ? [rendu, 1] : repris?.avant === p ? [repris, -1] : [null, 0];
    if (p === q || !achat || !etat.simulation) return;
    const { simulation } = etat;
    this.h = passerLeTemps(this.h, { ...etat, simulation: { ...simulation, terrainOffert: simulation.terrainOffert + signe * achat.offerts, pieces: simulation.pieces + signe * achat.pieces } });
  }
  annuler(): void {
    if (!this.peutAnnuler) return;
    const { etat } = this;
    const cible = this.h.passe.at(-1);
    this.h = annuler(this.h);
    this.rendre(etat, cible);
    this.solder(etat);
    this.changer();
  }
  refaire(): void {
    if (!this.peutRefaire) return;
    const { etat } = this;
    const [cible] = this.h.futur;
    this.h = refaire(this.h);
    this.rendre(etat, cible);
    this.solder(etat);
    this.changer();
  }

  /** Le nom d'un lieu suit sa pancarte dans l'historique : il part et revient avec elle. */
  private rendre(de: EtatJeu, cible: EtatJeu | undefined): void {
    if (cible) this.h = passerLeTemps(this.h, rendreNoms(de, this.etat, cible));
  }

  /** Remplace toute la partie (chargement, nouveau terrain) ; l’historique repart de zéro. */
  remplacer(etat: EtatJeu): void {
    this.h = creerHistorique(mettreEnMurs(etat));
    this.changer();
  }

  /** Le temps passe, et les gens marchent : ni pas d'annulation, ni sauvegarde. */
  avancer(dt: number): void {
    const de = this.h.present;
    const { vitesse } = de.horloge;
    const debut = performance.now();
    this.h = passerLeTemps(this.h, avancerPartie(de, this.souffle.tenir(dt, vitesse)));
    this.souffle.noter(minutesEntre(de.horloge, this.h.present.horloge), performance.now() - debut);
  }
  private readonly souffle = new Souffle();
  reglerHeure(heure: number): void {
    const r = reglerHeure(this.etat, heure);
    if (r.ok) this.h = pousser(this.h, r.etat);
    this.changer();
  }
  /** La construction met le temps en pause ; `null` hors de la construction. */
  private suspension: { avant: Horloge['vitesse']; relancee: boolean } | null = null;
  /** Vrai si le temps est arrêté par la construction, et non par le joueur. */
  get enChantier(): boolean {
    return !!this.suspension && !this.suspension.relancee && this.suspension.avant > 0;
  }
  suspendre(): void {
    if (this.suspension) return;
    this.suspension = { avant: this.etat.horloge.vitesse, relancee: false };
    this.poserVitesse(0);
  }
  /** Fin de la construction : le temps reprend comme avant. */
  reprendre(): void {
    const p = this.suspension;
    if (!p) return;
    this.suspension = null;
    // Si le joueur a touché à la vitesse entre-temps, c'est son choix qui vaut.
    if (!p.relancee) this.poserVitesse(p.avant);
  }
  reglerVitesse(v: number): void {
    if (this.suspension) this.suspension.relancee = true;
    this.poserVitesse(v);
  }
  private avantPause: number = 1;
  /** Arrête le temps, ou le relance comme avant. */
  basculerPause(): void {
    const { vitesse } = this.etat.horloge;
    if (vitesse) this.avantPause = vitesse;
    this.reglerVitesse(vitesse ? 0 : this.avantPause);
  }
  private poserVitesse(v: number): void {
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
  /** Les plans ont changé dans une autre fenêtre : ils sont déjà enregistrés. */
  recevoirPlans(plans: readonly PlanPersonnel[]): void {
    this.plans = plans;
    this.version++;
    for (const f of this.abonnes) f();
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
  /** Ce qui s'enregistre : la pause de la construction ne doit pas survivre à la page. */
  private get aRanger(): EtatJeu {
    const { etat, suspension: p } = this;
    return p && !p.relancee ? { ...etat, horloge: { ...etat.horloge, vitesse: p.avant } } : etat;
  }
  sauver(): void {
    if (this.ecritureAutorisee) void this.rangement?.partie.sauver(this.aRanger);
  }
  /** Écrit tout de suite : la page se cache. */
  finir(): void {
    if (!this.ecritureAutorisee || !this.rangement) return;
    this.sauver();
    void this.rangement.partie.finir();
    void this.rangement.plans.finir();
  }

  /** Reprend une partie copiée : un pas d'annulation, et les plans s'ajoutent à ceux du joueur. */
  reprendreCopie(lu: { etat: EtatJeu; plans: readonly PlanPersonnel[] | null }): void {
    const { compteur = 0 } = this.etat;
    this.valider({ ...lu.etat, compteur: Math.max(compteur, lu.etat.compteur ?? 0) });
    this.reglerHeure(lu.etat.horloge.heure);
    const tous = unirPlans(this.plans, lu.plans ?? []);
    if (tous !== this.plans) this.changerPlans(tous);
    this.finir();
  }

  /** Partie et plans en un seul texte, pour l'instantané d'une page republiée. */
  instantane(): string {
    return JSON.stringify({ ...(this.nom && { nom: this.nom }), partie: serialiser(this.aRanger), plans: serialiserPlans(this.plans) });
  }
}

const VECU = ['portes', 'volets', 'simulation'] as const;
/** Ce que la vie du jeu a changé entre `base` et `present`, et que le geste (`etat`) n'a pas touché lui-même. */
function vecuDepuis(etat: EtatJeu, base: EtatJeu, present: EtatJeu): Partial<EtatJeu> {
  const vecu: Partial<EtatJeu> = Object.fromEntries(VECU.filter((k) => etat[k] === base[k] && present[k] !== base[k]).map((k) => [k, present[k]]));
  const carte = garderVu(etat, present);
  return carte ? { ...vecu, carte } : vecu;
}
/** La carte d'`etat`, avec ce que la marche a découvert entre-temps : la brume ne revient jamais. Rien s'il n'y a rien à ajouter. */
export function garderVu({ carte }: EtatJeu, { carte: vue }: EtatJeu): EtatJeu['carte'] {
  if (!carte || !vue || carte.decouvert === vue.decouvert) return undefined;
  return { ...carte, decouvert: unir(vue.decouvert, carte.decouvert) };
}

/** Les plans du joueur, et ceux d'une copie qu'il n'a pas encore. */
export function unirPlans(miens: readonly PlanPersonnel[], siens: readonly PlanPersonnel[]): readonly PlanPersonnel[] {
  const connus = new Set(miens.map((p) => JSON.stringify([p.nom, p.maison])));
  let n = Math.max(0, ...miens.map((p) => Number(/^perso-(\d+)$/.exec(p.id)?.[1] ?? 0)));
  const neufs = siens.filter((p) => !connus.has(JSON.stringify([p.nom, p.maison]))).map((p) => ({ ...p, id: `perso-${++n}` }));
  return neufs.length ? [...miens, ...neufs] : miens;
}

/** Relit une partie copiée par le joueur : un instantané, ou la partie seule. */
export function lireCopie(texte: string): ReturnType<typeof lireInstantane> {
  const net = texte.trim();
  return lireInstantane(net) ?? lireInstantane({ partie: net });
}

/** Le pays dont parle un texte copié, sans rien vérifier d'autre : de quoi fabriquer sa carte avant de le relire. */
export function carteDeCopie(texte: string): { graine: number; taille: TailleCarte } | null {
  try {
    const b = JSON.parse(texte) as { partie?: unknown; carte?: unknown } | null;
    const c = ((typeof b?.partie === 'string' ? JSON.parse(b.partie) : b) as { carte?: { graine?: unknown; taille?: unknown } | null } | null)?.carte;
    if (typeof c?.graine !== 'number' || !Number.isFinite(c.graine) || typeof c.taille !== 'string' || !Object.hasOwn(COTE_CARTE, c.taille)) return null;
    return { graine: c.graine, taille: c.taille as TailleCarte };
  } catch {
    return null;
  }
}

/** Relit un instantané ; null s'il ne contient pas de partie lisible. `nom` : absent des copies d'avant, et de l'Atelier. */
export function lireInstantane(donnees: unknown): { etat: EtatJeu; plans: readonly PlanPersonnel[] | null; nom?: string } | null {
  try {
    const b = (typeof donnees === 'string' ? JSON.parse(donnees) : donnees) as { partie?: unknown; plans?: unknown; nom?: unknown } | null;
    if (typeof b?.partie !== 'string') return null;
    const r = deserialiser(b.partie);
    if (!r.ok) return null;
    const p = typeof b.plans === 'string' ? deserialiserPlans(b.plans) : null;
    const nom = typeof b.nom === 'string' ? b.nom.trim() : '';
    return { etat: r.etat, plans: p?.ok ? p.valeur : null, ...(nom && { nom }) };
  } catch {
    return null;
  }
}

/** Le nom d'un pays collé : celui du joueur, suivi de « (copie) » s'il est déjà dans la liste, comme pour « Faire une copie ». */
export const nomDeCopie = (nom: string, pris: readonly string[]): string => (pris.includes(nom) ? `${nom.slice(0, 32).trimEnd()} (copie)` : nom);

/** Prévient une seule fois si le stockage lâche en cours de route : la partie ne tient plus que dans la page. */
export function surveillerStockage(partie: Partie, magasin: Pick<Magasin<EtatJeu>, 'support'>, prevenir: (texte: string) => void): void {
  let prevenu = false;
  partie.ecouter(() => setTimeout(() => {
    if (prevenu || magasin.support() !== 'memoire') return;
    prevenu = true;
    partie.stockagePerdu = true;
    prevenir('Le navigateur n’a plus de place pour ta partie : elle sera perdue en fermant la page.');
  }, 2500));
}
