import { COTE_CARTE, type TailleCarte } from '../../carte/contrat';
import type { EtatJeu, Horloge } from '../contrat';
import {
  type Historique, type Magasin, type PlanPersonnel, annuler, creerHistorique, deserialiser, deserialiserPlans, enregistrerPlan, etatInitial, mettreEnMurs, passerLeTemps, peutAnnuler, peutRefaire,
  pousser, refaire, reglerHeure, reglerVitesse, serialiser, serialiserPlans, supprimerPlan,
} from '../../modele';
import { VITESSES } from '../../modele/horloge';
import { unir } from '../../modele/masque';
import { DELAI_DEMOLITION } from '../../simulation/donnees/chantiers';
import { avancerPartie } from './lectures';
import { type Repaye, aRepayer } from './repayer';
import { rattraper, reporter } from './brouillon';
import { Souffle, minutesEntre } from './souffle';

/** L'état de la partie, son historique et sa sauvegarde : la seule source de vérité de l'interface. */

export interface Rangement {
  partie: Pick<Magasin<EtatJeu>, 'sauver' | 'finir' | 'support'>;
  plans: Pick<Magasin<readonly PlanPersonnel[]>, 'sauver' | 'finir'>;
}

/** Passé ce délai, ce qui n'est plus au plan est démoli ou abandonné. */
const tropTard = (present: EtatJeu, depuis: number): boolean => present.simulation!.pas - depuis >= DELAI_DEMOLITION * 60;

/** Annuler a rendu une démolition en tracé : l'historique d'avant ce toucher, pour que Refaire y revienne et que rien de ce qu'il rendait ne se perde. */
interface Suite { passe: Historique['passe']; futur: Historique['futur']; aRefaire: readonly { base: EtatJeu | null; depuis?: number }[] }

export class Partie {
  private histoire!: Historique;
  /** L'état d'où vient chaque heure encore en usage : un geste ou un bouton préparé plus tôt se rattrape à partir de là (`valider`). */
  private readonly heures = new WeakMap<Horloge, EtatJeu>();
  private get h(): Historique {
    return this.histoire;
  }
  private set h(h: Historique) {
    this.histoire = h;
    this.heures.set(h.present.horloge, h.present);
  }
  /**
   * Un tracé que « Bâtir » n'a pas encore commandé : le monde vit sans lui. `pas` et `passe` : où en est l'historique du monde ; ce qui vient après
   * est du tracé. `base` : le monde au premier pas du tracé, d'où il se compte. Les gens, les réserves, les pièces et la terre que l'on possède ne
   * sont jamais du tracé : `etat` et `monde` ont toujours les mêmes.
   */
  private brouillon: { monde: EtatJeu; pas: number; passe: Historique['passe']; base: EtatJeu; rendu?: Suite } | null = null;
  /** Pour chaque pas que Refaire peut rendre : le monde d'où comptait ce tracé, ou null si c'était bâti. Un tracé ne revient qu'en tracé. */
  private aRefaire: readonly { base: EtatJeu | null; depuis?: number }[] = [];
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
    // Au milieu d'un tracé, Refaire ne rend que du tracé : ce qui était bâti attend « Bâtir ».
    // Celui d'Annuler sur une démolition se défait aussi : c'est l'Annuler de trop.
    if (this.brouillon?.rendu) return true;
    return peutRefaire(this.h) && !(this.enTrace && !this.aRefaire[0]?.base);
  }
  get vide(): boolean {
    const { maisons, enceintes = [], dallages = [], meubles, exterieurs, traces, simulation } = this.etat;
    // La caravane du départ est arrivée avec le joueur : il n'a encore rien bâti.
    const siens = exterieurs.filter((e) => e.id !== simulation?.caravane?.objetId);
    return !maisons.length && !enceintes.length && !dallages.length && !meubles.length && !siens.length && !traces.length;
  }

  // ───────────── Un tracé en cours ─────────────

  /** À partir d'ici, ce qui se trace n'est qu'un aperçu : rien n'est commandé, livré ni payé avant `confirmer`. */
  ouvrirBrouillon(): void {
    this.effacer();
    this.brouillon = { monde: this.etat, pas: this.pas, passe: this.h.passe, base: this.etat };
  }
  /** La partie sans ce que l'on trace : ce que lisent Royaume, les réserves et les alertes, car un tracé n'est pas un travail en cours. */
  get monde(): EtatJeu {
    return this.brouillon?.monde ?? this.etat;
  }
  /** Un tracé peut-il commencer, ou est-il commencé ? */
  get enBrouillon(): boolean {
    return !!this.brouillon;
  }
  /** Y a-t-il quelque chose de tracé, et pas encore bâti ? */
  get enTrace(): boolean {
    return !!this.brouillon && this.pas > this.brouillon.pas;
  }
  /** Ce que Refaire rendrait est-il un tracé qui n'a jamais été bâti ? */
  get refaitUnTrace(): boolean {
    return !!this.trace;
  }
  /**
   * Refaire remettrait-il quelque chose qui est à refaire pour de bon ? Le rendre tel quel le ferait payer et bâtir une seconde fois sans le dire : il
   * revient donc en tracé, avec son prix, et « Bâtir » le commande. Tant que l'ouvrage tient encore, il revient bâti et ne coûte rien.
   */
  get refaitAPayer(): Repaye | null {
    const [r, apres, { present }] = [this.aRefaire[0], this.h.futur[0], this.h];
    if (!r || r.base || r.depuis === undefined || !apres || !present.simulation) return null;
    return this.duPour(present, apres, r.depuis);
  }
  /** De même pour Annuler, quand c'est une démolition que l'on défait trop tard. L'état d'avant ce geste sait à quelle heure il s'est fait. */
  get annuleAPayer(): Repaye | null {
    const { present, passe, geste } = this.h;
    const avant = passe.at(-1);
    if (this.enTrace || geste || !avant?.simulation) return null;
    return this.duPour(present, avant, avant.simulation.pas);
  }
  /** La session le demande, puis la partie, pour un même toucher : on ne le calcule qu'une fois. */
  private su: { present: EtatJeu; cible: EtatJeu; du: Repaye | null } | null = null;
  private duPour(present: EtatJeu, cible: EtatJeu, depuis: number): Repaye | null {
    if (this.su?.present !== present || this.su.cible !== cible) this.su = { present, cible, du: aRepayer(present, cible, tropTard(present, depuis)) };
    return this.su.du;
  }
  /** Ce qui était démoli revient en tracé, par-dessus la partie telle qu'elle est ; la démolition, elle, est faite : « Effacer le tracé », puis Annuler, passe au geste d'avant. */
  private rendreEnTrace(): void {
    this.effacer();
    const { h } = this;
    const avant = h.passe.at(-1)!;
    // Les gestes plus anciens se défont sur ce qui reste : les états gardés d'alors ne doivent pas ramener ce qui est démoli.
    const passe = h.passe.slice(0, -1).map((e) => ({ ...reporter(avant, h.present, e), horloge: e.horloge, ...(e.simulation && { simulation: e.simulation }) }));
    this.brouillon = { monde: h.present, pas: --this.pas, passe, base: h.present, rendu: { passe: h.passe, futur: h.futur, aRefaire: this.aRefaire } };
    this.h = { ...h, present: this.duMonde(annuler(h).present, h.present), passe: [...passe, h.present], futur: [] };
    this.aRefaire = [];
    this.pas++;
    this.changer();
  }
  /** Si Refaire rend un tracé, le monde d'où il compte. */
  private get trace(): EtatJeu | null {
    return this.aRefaire[0]?.base ?? (this.refaitAPayer ? this.h.present : null);
  }
  /** « Bâtir » : le tracé entre dans la partie, tel qu'on le voit. */
  confirmer(): void {
    const { brouillon: b, h } = this;
    if (!b) return;
    // C'est maintenant que l'on commande, même si l'on a commencé à tracer hier : l'heure de ces gestes est celle de « Bâtir » (`annuleAPayer`).
    const du = h.passe.length - (this.pas - b.pas);
    const { simulation } = b.monde;
    if (simulation && this.enTrace) this.h = { ...h, passe: h.passe.map((e, i) => (i >= du ? { ...e, simulation } : e)) };
    this.brouillon = null;
    this.changer();
  }
  /** Tout ce qui n'est pas bâti s'en va : la partie est exactement celle que l'on aurait eue sans rien tracer. Refaire rend le tracé, d'un seul pas, toujours à bâtir. Vrai s'il y en avait un. */
  effacer(): boolean {
    const { brouillon: b, h, enTrace, aRefaire } = this;
    if (!b) return false;
    this.brouillon = null;
    if (h.present === b.monde) return false;
    this.h = { ...h, present: this.duMonde(b.monde, b.monde), passe: b.passe, futur: enTrace ? [h.present] : h.futur, geste: null };
    if (enTrace) this.aRefaire = [{ base: b.base }];
    // Ce que Refaire rendait avant ce tracé, et qui avait été bâti, n'est pas perdu.
    if (enTrace && b.rendu?.futur.length) {
      this.h = { ...this.h, futur: b.rendu.futur };
      this.aRefaire = b.rendu.aRefaire;
    } else if (enTrace && aRefaire.length && !aRefaire[0]!.base) {
      this.h = { ...this.h, futur: [h.present, ...h.futur] };
      this.aRefaire = [{ base: b.base }, ...aRefaire];
    }
    this.pas = b.pas;
    this.changer();
    return enTrace;
  }
  /** `etat`, avec ce qui n'appartient qu'au monde ; les identifiants déjà donnés à un tracé ne resservent pas, même s'il est retiré. */
  private duMonde(etat: EtatJeu, monde: EtatJeu): EtatJeu {
    const compteur = Math.max(etat.compteur ?? 0, this.h.present.compteur ?? 0);
    const suite = { ...etat, horloge: monde.horloge, ...(compteur && { compteur }) } as Record<string, unknown>;
    for (const k of ['simulation', 'portes', 'volets'] as const) if (monde[k] === undefined) delete suite[k]; else suite[k] = monde[k];
    return suite as unknown as EtatJeu;
  }
  /** Ce que `f` change dans ce que l'on voit et qui n'est pas du tracé (une porte, un ordre, l'heure) vaut aussi pour le monde. */
  private vraiment(f: () => void): void {
    const de = this.h.present;
    f();
    this.oublierPartis(de);
    if (this.brouillon) this.brouillon.monde = reporter(de, this.h.present, this.brouillon.monde);
  }

  /** Un meuble vendu ou emporté pendant que la vie suit son cours n'est plus à nous : ni Annuler ni Refaire ne le remettent au plan, où il serait à refaire. */
  private oublierPartis(de: EtatJeu): void {
    const { h, brouillon: b } = this;
    const monde = b?.monde ?? h.present;
    if (monde.meubles === de.meubles) return;
    const la = new Set([...monde.meubles, ...h.present.meubles, ...(h.present.simulation?.ranges ?? [])].map((x) => x.id));
    const partis = new Set(de.meubles.flatMap((x) => (la.has(x.id) ? [] : [x.id])));
    if (!partis.size) return;
    const sans = (e: EtatJeu): EtatJeu => (e.meubles.some((x) => partis.has(x.id)) ? { ...e, meubles: e.meubles.filter((x) => !partis.has(x.id)) } : e);
    this.h = { ...h, passe: h.passe.map(sans), futur: h.futur.map(sans) };
    if (b) b.passe = b.passe.map(sans);
    if (b?.rendu) b.rendu = { ...b.rendu, passe: b.rendu.passe.map(sans), futur: b.rendu.futur.map(sans) };
  }

  ecouter(f: () => void): void {
    this.abonnes.push(f);
  }

  /**
   * Enregistre le résultat d'une action : UN pas d'annulation. Rien si l'état n'a pas changé. Vrai si un pas est né.
   * `base` : l'état d'où un geste est parti ; tout ce que la vie du jeu a changé depuis (gens, réserves, arbres, portes) est gardé.
   * Ce qui paie ou acquiert n'est jamais du tracé : fait sur le monde si rien n'est tracé, refusé sinon.
   */
  valider(nouveau: EtatJeu, base?: EtatJeu): boolean {
    const avant = this.h;
    // Un plan tout fait se pose encore en pièces : tout ce qui est gardé est fait de murs.
    // Le temps a pu courir depuis le début du geste : il s'applique à la partie telle qu'elle est, sans rien défaire de ce qui s'est passé.
    const depuis = base ?? (nouveau.horloge === avant.present.horloge ? avant.present : this.heures.get(nouveau.horloge) ?? avant.present);
    const etat = rattraper(depuis, mettreEnMurs(nouveau), avant.present);
    if (!etat) this.depasse();
    if (!etat || !this.permis(avant.present, etat)) return false;
    if (etat !== avant.present) this.h = pousser(avant, { ...etat, horloge: avant.present.horloge });
    if (this.h.passe === avant.passe) {
      this.h = avant;
      return false;
    }
    const b = this.brouillon;
    if (b && this.engage(avant.present, this.h.present)) {
      this.h = avant;
      if (this.enTrace) return false;
      let fait = false;
      this.pourDeBon(() => { fait = this.valider(nouveau, base); });
      return fait;
    }
    if (b && this.pas === b.pas) b.base = avant.present;
    this.aRefaire = [];
    this.gestes++;
    this.pas++;
    this.changer();
    return true;
  }
  /** Un geste que ce qui s'est passé entre-temps rend impossible. La session le dit. */
  depasse: () => void = () => {};
  /** De `avant` à `apres`, a-t-on payé, acquis ou ordonné quelque chose ? */
  engage(avant: EtatJeu, apres: EtatJeu): boolean {
    return apres.simulation !== avant.simulation || apres.carte?.possede !== avant.carte?.possede;
  }
  /** Ce geste est-il permis ? La session y refuse ce qui toucherait à la terre d'une famille, et le dit. */
  permis: (avant: EtatJeu, apres: EtatJeu) => boolean = () => true;
  /** Gestes de construction validés depuis l'ouverture. */
  gestes = 0;
  /** Applique et sauvegarde ce qui n'est pas de la construction (ouvrir une porte, la barrer) : « Annuler » n'y touche pas. */
  vivre(etat: EtatJeu): void {
    if (etat === this.etat) return;
    this.vraiment(() => { this.h = passerLeTemps(this.h, { ...etat, horloge: this.etat.horloge }); });
    this.changer();
  }
  /** Un ordre donné hors de la carte : il porte sur le monde, qui ne sait rien de ce que l'on trace. */
  ordonner<R extends { ok: true; etat: EtatJeu } | { ok: false }>(commande: (etat: EtatJeu) => R): R {
    const b = this.brouillon;
    const r = commande(this.monde);
    if (!r.ok) return r;
    if (b) {
      const de = b.monde;
      b.monde = { ...r.etat, horloge: de.horloge };
      this.h = passerLeTemps(this.h, this.duMonde(reporter(de, b.monde, this.etat), b.monde));
      this.oublierPartis(de);
      this.changer();
    } else this.vivre(r.etat);
    return r;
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
  /** Où l'on en est dans l'historique : un geste avance d'un pas, Annuler recule d'un. */
  pas = 0;
  /** Défait tout ce qui a été fait depuis ce pas ; Refaire peut le ramener. */
  revenirA(pas: number): void {
    const { enBrouillon } = this;
    while (this.pas > pas && this.peutAnnuler) this.annuler();
    if (!enBrouillon) this.effacer();
  }
  annuler(): void {
    if (!this.peutAnnuler) return;
    if (this.annuleAPayer) return this.rendreEnTrace();
    const b = this.brouillon;
    // Rien n'est tracé : c'est ce qui était déjà bâti que l'on défait, pour de bon.
    if (b && this.pas <= b.pas) return this.pourDeBon(() => this.annuler());
    const { etat } = this;
    this.pas--;
    this.h = annuler(this.h);
    this.aRefaire = [{ base: b ? b.base : null, ...(!b && etat.simulation && { depuis: etat.simulation.pas }) }, ...this.aRefaire];
    if (b) this.h = passerLeTemps(this.h, this.pas === b.pas ? this.duMonde(b.monde, b.monde) : this.duMonde(reporter(b.base, this.etat, b.monde), b.monde));
    else this.solder(etat);
    this.changer();
  }
  refaire(): void {
    if (!this.peutRefaire) return;
    const { brouillon: r } = this;
    if (r?.rendu) {
      // L'Annuler de trop s'en va avec son tracé : l'historique est celui d'avant, sur la partie telle qu'elle est.
      this.h = { ...this.h, present: this.duMonde(r.monde, r.monde), passe: r.rendu.passe, futur: r.rendu.futur, geste: null };
      this.aRefaire = r.rendu.aRefaire;
      this.pas = r.pas + 1;
      this.brouillon = null;
      return this.changer();
    }
    const aPayer = !!this.refaitAPayer;
    const base = this.trace;
    // Un tracé jamais bâti revient à bâtir.
    if (base && !this.brouillon) this.ouvrirBrouillon();
    const b = this.brouillon;
    if (b && !base) return this.pourDeBon(() => this.refaire());
    const { etat, h } = this;
    if (b && this.pas === b.pas) b.base = b.monde;
    this.pas++;
    this.h = refaire(h);
    this.aRefaire = this.aRefaire.slice(1);
    if (b && base) this.h = passerLeTemps(this.h, this.duMonde(aPayer ? this.h.present : reporter(base, h.futur[0]!, b.monde), b.monde));
    else this.solder(etat);
    this.changer();
  }
  /** Le tracé est vide : ce geste porte sur le monde, puis l'on peut tracer de nouveau. */
  private pourDeBon(f: () => void): void {
    this.effacer();
    f();
    this.ouvrirBrouillon();
  }

  /** Remplace toute la partie (chargement, nouveau terrain) ; l’historique repart de zéro. */
  remplacer(etat: EtatJeu): void {
    this.brouillon = null;
    this.aRefaire = [];
    this.h = creerHistorique(mettreEnMurs(etat));
    this.changer();
  }

  /** Le temps passe, et les gens marchent : ni pas d'annulation, ni sauvegarde. */
  avancer(dt: number): void {
    const { brouillon: b } = this;
    // Le monde vit sans le tracé ; ce qu'il a changé se voit, et le tracé reste par-dessus.
    const de = b ? { ...b.monde, ...(b.monde.compteur !== undefined && { compteur: Math.max(b.monde.compteur, this.h.present.compteur ?? 0) }) } : this.h.present;
    const { vitesse } = de.horloge;
    const debut = performance.now();
    const suite = avancerPartie(de, this.souffle.tenir(dt, vitesse));
    this.h = passerLeTemps(this.h, b ? reporter(de, suite, this.h.present) : suite);
    if (b) b.monde = suite;
    this.oublierPartis(de);
    this.souffle.noter(minutesEntre(de.horloge, this.h.present.horloge), performance.now() - debut);
  }
  private readonly souffle = new Souffle();
  reglerHeure(heure: number): void {
    const r = reglerHeure(this.etat, heure);
    this.vraiment(() => { if (r.ok) this.h = pousser(this.h, r.etat); });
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
  private avantPause: Horloge['vitesse'] = 1;
  /** Chaque fois que le temps s'arrête : la vitesse à reprendre. Pour qui la garde d'une visite à l'autre ; elle n'est pas dans la partie. */
  pauseRetenue: ((v: number) => void) | null = null;
  /** La vitesse que le temps reprendra, quel que soit ce qui l'a arrêté : le bouton, Espace, la construction. */
  get vitesseAvantPause(): Horloge['vitesse'] {
    return this.avantPause;
  }
  retenirVitesse(v: number): void {
    const x = VITESSES.find((y) => y === v);
    if (x) this.avantPause = x;
  }
  /** Arrête le temps, ou le relance comme avant. */
  basculerPause(): void {
    const { vitesse } = this.etat.horloge;
    this.reglerVitesse(vitesse ? 0 : this.avantPause);
  }
  private poserVitesse(v: number): void {
    const { vitesse } = this.etat.horloge;
    if (!v && vitesse) {
      this.avantPause = vitesse;
      this.pauseRetenue?.(vitesse);
    }
    const r = reglerVitesse(this.etat, v);
    this.vraiment(() => { if (r.ok) this.h = pousser(this.h, r.etat); });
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
  /** Ce qui s'enregistre, copie de secours comprise : ni la pause de la construction, ni un tracé qui n'est pas bâti ne survivent à la page. */
  get aRanger(): EtatJeu {
    const { suspension: p } = this;
    const etat = this.monde;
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
    this.effacer();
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
