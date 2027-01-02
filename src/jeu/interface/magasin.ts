import { COTE_CARTE, type TailleCarte } from '../../carte/contrat';
import type { EtatJeu, Horloge } from '../contrat';
import {
  type Historique, type Magasin, type PlanPersonnel, annuler, creerHistorique, deserialiser, deserialiserPlans, enregistrerPlan, etatInitial, mettreEnMurs, passerLeTemps, peutAnnuler, peutRefaire,
  pousser, refaire, reglerHeure, reglerVitesse, serialiser, serialiserPlans, supprimerPlan,
} from '../../modele';
import type { Niveau, ResultatDetaille } from '../../modele';
import { rendreOutils } from '../../modele/balcon-pose';
import { vueOutils } from '../../modele/chantier-etages';
import { VITESSES } from '../../modele/horloge';
import { unir } from '../../modele/masque';
import { DELAI_DEMOLITION } from '../../simulation/donnees/chantiers';
import { avancerPartie, oublierNoms, rendreNoms, suivreNumeros } from './lectures';
import { type Repaye, aRepayer, memePlan, queDeLaVigne, sansAjouts } from './repayer';
import { rattraper, reporter } from './brouillon';
import { Souffle, minutesEntre } from './souffle';

/** L'état de la partie, son historique et sa sauvegarde : la seule source de vérité de l'interface. */

export interface Rangement {
  partie: Pick<Magasin<EtatJeu>, 'sauver' | 'finir' | 'support'>;
  plans: Pick<Magasin<readonly PlanPersonnel[]>, 'sauver' | 'finir'>;
}

/** Passé ce délai, ce qui n'est plus au plan est démoli ou abandonné. */
const tropTard = (present: EtatJeu, depuis: number): boolean => present.simulation!.pas - depuis >= DELAI_DEMOLITION * 60;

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
   * sont jamais du tracé : `etat` et `monde` ont toujours les mêmes. `rendu` : ce tracé vient d'Annuler ou de Refaire (`glisser`) ; c'est l'état gardé
   * dans la pile que l'on montre là, tel qu'il y était.
   */
  private brouillon: { monde: EtatJeu; pas: number; passe: Historique['passe']; base: EtatJeu; rendu?: EtatJeu } | null = null;
  /** Pour chaque pas que Refaire peut rendre : le monde d'où comptait ce tracé, ou null si c'était bâti. Un tracé ne revient qu'en tracé. */
  private aRefaire: readonly { base: EtatJeu | null }[] = [];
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

  /** La partie entière, avec tous les niveaux de ses maisons. */
  get reel(): EtatJeu {
    return this.h.present;
  }

  // ───────────── Construire à un étage ─────────────

  /** Le niveau des maisons que les outils de Construire ont sous la main ; 0 : le bas, et la partie telle qu'elle est. */
  niveau = 0;
  private vue: { reel: EtatJeu; n: number; etat: EtatJeu } | null = null;
  /** La partie entière d'où vient, ou que donnerait, chaque état vu d'un étage. */
  private readonly entiers = new WeakMap<EtatJeu, ResultatDetaille>();
  /** Ce que lisent et changent les outils : à un étage, chaque maison n'y a que ce niveau-là. */
  get etat(): EtatJeu {
    return this.niveau ? this.vuDIci(this.reel) : this.reel;
  }
  private vuDIci(reel: EtatJeu): EtatJeu {
    if (this.vue?.reel !== reel || this.vue.n !== this.niveau) {
      this.vue = { reel, n: this.niveau, etat: vueOutils(reel, this.niveau) };
      this.entiers.set(this.vue.etat, { ok: true, etat: reel });
    }
    return this.vue.etat;
  }
  /** La partie entière que donnerait cet état vu d'un étage, ou pourquoi il ne tient pas ; lui-même, en bas. */
  entier(vu: EtatJeu, base?: EtatJeu): ResultatDetaille {
    if (!this.niveau) return { ok: true, etat: vu };
    let r = this.entiers.get(vu);
    if (!r) {
      const de = base && this.entiers.get(base);
      this.entiers.set(vu, (r = rendreOutils(de?.ok ? de.etat : this.heures.get(vu.horloge) ?? this.reel, this.niveau as Niveau, vu)));
    }
    return r;
  }
  /** Une commande qui parle de la maison entière (un étage, un escalier), donnée d'ici : son résultat se montre et se valide comme celui des autres outils. */
  surLeTout<R extends { ok: true; etat: EtatJeu } | { ok: false }>(commande: (reel: EtatJeu, n: number) => R, base: EtatJeu = this.etat): R {
    const de = this.niveau ? this.entiers.get(base) : null;
    const r = commande(de?.ok ? de.etat : this.niveau ? this.reel : base, this.niveau);
    if (!r.ok || !this.niveau) return r;
    const etat = vueOutils(r.etat, this.niveau);
    this.entiers.set(etat, { ok: true, etat: r.etat });
    return { ...r, etat };
  }
  get peutAnnuler(): boolean {
    return peutAnnuler(this.h);
  }
  get peutRefaire(): boolean {
    // Au milieu d'un tracé, Refaire ne rend que la suite de ce tracé : ce qui était bâti attend « Bâtir ». Un tracé rendu, lui, n'est qu'une étape de la pile.
    const suite = !!this.aRefaire[0]?.base;
    return peutRefaire(this.h) && !(this.enTrace && (this.brouillon!.rendu ? suite : !suite));
  }
  get vide(): boolean {
    const { maisons, enceintes = [], dallages = [], meubles, exterieurs, traces, simulation } = this.reel;
    // La caravane du départ est arrivée avec le joueur : il n'a encore rien bâti.
    const siens = exterieurs.filter((e) => e.id !== simulation?.caravane?.objetId);
    return !maisons.length && !enceintes.length && !dallages.length && !meubles.length && !siens.length && !traces.length;
  }

  // ───────────── Un tracé en cours ─────────────

  /** À partir d'ici, ce qui se trace n'est qu'un aperçu : rien n'est commandé, livré ni payé avant `confirmer`. */
  ouvrirBrouillon(): void {
    this.effacer();
    this.brouillon = { monde: this.reel, pas: this.pas, passe: this.h.passe, base: this.reel };
  }
  /** La partie sans ce que l'on trace : ce que lisent Royaume, les réserves et les alertes, car un tracé n'est pas un travail en cours. */
  get monde(): EtatJeu {
    return this.brouillon?.monde ?? this.reel;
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
    return !!this.aRefaire[0]?.base;
  }
  /**
   * Annuler ou Refaire remettraient-ils quelque chose qui est à refaire pour de bon ? Le rendre tel quel le ferait payer et bâtir une seconde fois sans le
   * dire : il revient donc en tracé, avec son prix, et « Bâtir » le commande. Tant que l'ouvrage tient encore, il revient bâti et ne coûte rien.
   */
  get annuleAPayer(): Repaye | null {
    return this.duPour(this.h.passe.at(-1));
  }
  get refaitAPayer(): Repaye | null {
    return this.refaitUnTrace ? null : this.duPour(this.h.futur[0]);
  }
  /** La session le demande, puis la partie, pour un même toucher : on ne le calcule qu'une fois. */
  private su: { present: EtatJeu; cible: EtatJeu; du: Repaye | null } | null = null;
  private duPour(cible: EtatJeu | undefined): Repaye | null {
    const { monde: present } = this;
    if (!cible?.simulation || !present.simulation || (this.enTrace && !this.brouillon!.rendu)) return null;
    // Un état gardé sait à quelle heure on l'a quitté.
    if (this.su?.present !== present || this.su.cible !== cible) this.su = { present, cible, du: aRepayer(present, cible, tropTard(present, cible.simulation.pas)) };
    return this.su.du;
  }
  /**
   * Ce que « Bâtir » prendrait en ce moment pour le tracé rendu ; null s'il n'y en a pas. Ce qui tenait encore quand on l'a rendu peut être démoli depuis :
   * la simulation ne démolit qu'à l'heure juste, on recompte donc à chaque heure, et dès que ce qui est bâti change. `net` : sans rien tenir pour su.
   */
  prixDuRendu(net = false): Repaye | null {
    const { brouillon: b } = this;
    const sim = b?.monde.simulation;
    if (!b?.rendu || !sim) return null;
    const cle = this.clePrix(b.rendu, sim);
    if (net || !this.prix || cle.some((x, i) => x !== this.prix!.cle[i])) this.prix = { cle, du: aRepayer(b.monde, b.rendu, true) ?? {} };
    return this.prix.du;
  }
  /** Le tracé rendu n'est-il que de la vigne ? Elle a sa propre phrase. */
  get rendUneVigne(): boolean {
    const { brouillon: b } = this;
    return !!b?.rendu && queDeLaVigne(b.monde, this.reel);
  }
  private clePrix(rendu: EtatJeu, sim: NonNullable<EtatJeu['simulation']>): readonly unknown[] {
    return [rendu, sim.faits, sim.batis, sim.treilles?.ceps, Math.floor(sim.pas / 60)];
  }
  private prix: { cle: readonly unknown[]; du: Repaye } | null = null;
  /** « Bâtir » : le tracé entre dans la partie, tel qu'on le voit. */
  confirmer(): void {
    const { brouillon: b, h } = this;
    if (!b) return;
    if (b.rendu) {
      // Un geste de plus : la partie sans cet ouvrage entre dans la pile, et ce que Refaire rendait y reste.
      this.h = { ...h, passe: [...h.passe, b.monde].slice(-h.limite) };
      this.brouillon = null;
      this.rendre(b.monde, b.rendu);
      return this.changer();
    }
    // C'est maintenant que l'on commande, même si l'on a commencé à tracer hier : l'heure de ces gestes est celle de « Bâtir » (`annuleAPayer`).
    const du = h.passe.length - (this.pas - b.pas);
    const { simulation } = b.monde;
    if (simulation && this.enTrace) this.h = { ...h, passe: h.passe.map((e, i) => (i >= du ? { ...e, simulation } : e)) };
    this.brouillon = null;
    this.h = passerLeTemps(this.h, tenirLesNoms(b.monde, this.reel));
    this.changer();
  }
  /** Tout ce qui n'est pas bâti s'en va : la partie est exactement celle que l'on aurait eue sans rien tracer. Refaire rend le tracé, d'un seul pas, toujours à bâtir. Vrai s'il y en avait un. */
  effacer(): boolean {
    const { brouillon: b, h, enTrace } = this;
    if (!b) return false;
    this.brouillon = null;
    if (b.rendu) {
      // L'état que l'on montrait reste dans la pile : Refaire le rend, puis rend la suite.
      // Refaire venait-il d'ici ? On y est revenu : pas deux fois la même étape.
      const passe = h.passe.length && memePlan(h.passe.at(-1)!, b.monde) ? h.passe.slice(0, -1) : h.passe;
      this.h = { ...h, present: this.duMonde(b.monde, b.monde), passe, futur: [b.rendu, ...h.futur] };
      this.aRefaire = [{ base: null }, ...this.aRefaire];
    } else {
      if (h.present === b.monde) return false;
      this.h = { ...h, present: this.duMonde(b.monde, b.monde), passe: b.passe, futur: enTrace ? [h.present] : h.futur, geste: null };
      if (enTrace) this.aRefaire = [{ base: b.base }];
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
    if (b?.rendu) b.rendu = sans(b.rendu);
  }

  ecouter(f: () => void): void {
    this.abonnes.push(f);
  }

  /**
   * Enregistre le résultat d'une action : UN pas d'annulation. Rien si l'état n'a pas changé. Vrai si un pas est né.
   * `base` : l'état d'où un geste est parti ; tout ce que la vie du jeu a changé depuis (gens, réserves, arbres, portes) est gardé.
   * Ce qui paie ou acquiert n'est jamais du tracé : fait sur le monde si rien n'est tracé, refusé sinon.
   */
  valider(vu: EtatJeu, vuDe?: EtatJeu): boolean {
    // Un tracé rendu ne se retouche pas : « Bâtir », ou « Effacer le tracé ».
    if (this.brouillon?.rendu) return false;
    if (this.niveau) {
      const [r, de] = [this.entier(vu, vuDe), vuDe && this.entier(vuDe)];
      return r.ok && this.entrer(r.etat, de?.ok ? de.etat : undefined);
    }
    return this.entrer(vu, vuDe);
  }
  private entrer(nouveau: EtatJeu, base?: EtatJeu): boolean {
    const avant = this.h;
    // Un plan tout fait se pose encore en pièces : tout ce qui est gardé est fait de murs.
    // Le temps a pu courir depuis le début du geste : il s'applique à la partie telle qu'elle est, sans rien défaire de ce qui s'est passé.
    const depuis = base ?? (nouveau.horloge === avant.present.horloge ? avant.present : this.heures.get(nouveau.horloge) ?? avant.present);
    const etat = rattraper(depuis, mettreEnMurs(nouveau), avant.present);
    if (!etat) this.depasse();
    if (!etat || !this.permis(avant.present, etat)) return false;
    if (etat !== avant.present) {
      const suite = { ...etat, horloge: avant.present.horloge };
      // Un tracé ne change rien aux noms des lieux avant « Bâtir ».
      this.h = pousser(avant, this.brouillon ? suite : tenirLesNoms(avant.present, suite));
    }
    if (this.h.passe === avant.passe) {
      this.h = avant;
      return false;
    }
    const b = this.brouillon;
    if (b && this.engage(avant.present, this.h.present)) {
      this.h = avant;
      if (this.enTrace) return false;
      let fait = false;
      this.effacer();
      fait = this.entrer(nouveau, base);
      this.ouvrirBrouillon();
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
  vivre(vu: EtatJeu): void {
    const r = this.entier(vu);
    if (!r.ok) return;
    const { etat } = r;
    if (etat === this.reel) return;
    this.vraiment(() => { this.h = passerLeTemps(this.h, { ...etat, horloge: this.reel.horloge }); });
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
      this.h = passerLeTemps(this.h, this.duMonde(reporter(de, b.monde, this.reel), b.monde));
      this.oublierPartis(de);
      this.changer();
    } else this.vivre(r.etat);
    return r;
  }
  /** Terres achetées depuis l'ouverture : annuler l'achat rend le bon et les pièces, refaire les reprend. */
  private readonly achats = new Map<unknown, { avant: unknown; offerts: number; pieces: number }>();
  /** À appeler juste avant de valider un achat de terrain. */
  noterAchat(apres: EtatJeu): void {
    const [a, b] = [this.reel, apres];
    if (!a.simulation || !b.simulation || a.carte?.possede === b.carte?.possede) return;
    const [offerts, pieces] = [a.simulation.terrainOffert - b.simulation.terrainOffert, a.simulation.pieces - b.simulation.pieces];
    if (offerts || pieces) this.achats.set(b.carte?.possede, { avant: a.carte?.possede, offerts, pieces });
  }
  private solder(de: EtatJeu): void {
    const { reel: etat } = this;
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
  /**
   * L'historique est une pile, où Annuler et Refaire ne font que glisser : aucun des deux n'en ôte rien. Si l'état où l'on arrive demande de rebâtir, la
   * partie n'en prend que ce qu'il défait, et le reste se montre en tracé.
   */
  private glisser(sens: 'annuler' | 'refaire'): void {
    const { brouillon: b, h: avant } = this;
    const du = sens === 'annuler' ? this.annuleAPayer : this.refaitAPayer;
    const ici = b?.rendu ?? avant.present;
    const h: Historique = { ...avant, present: b ? this.duMonde(b.monde, b.monde) : avant.present };
    const cible = (sens === 'annuler' ? h.passe.at(-1) : h.futur[0])!;
    this.brouillon = null;
    if (sens === 'annuler') {
      this.h = { ...annuler(h), futur: [ici, ...h.futur] };
      this.aRefaire = [{ base: null }, ...this.aRefaire];
      this.pas--;
    } else {
      this.h = { ...refaire(h), passe: [...h.passe, ici].slice(-h.limite) };
      this.aRefaire = this.aRefaire.slice(1);
      this.pas++;
    }
    if (du) {
      const tout = this.h.present;
      this.h = passerLeTemps(this.h, sansAjouts(h.present, tout));
      // Ce qui s'en va emporte son nom ; ce qui se montre en tracé ne reprend le sien qu'à « Bâtir ».
      this.rendre(h.present, cible);
      this.solder(h.present);
      const monde = this.h.present;
      this.brouillon = { monde, pas: this.pas - 1, passe: this.h.passe, base: monde, rendu: cible };
      this.h = passerLeTemps(this.h, this.duMonde(tout, monde));
      // Rien ne s'est défait au passage : le prix est déjà connu. Sinon, un chantier vient de quitter la partie, et le prix se recompte.
      this.prix = memePlan(monde, h.present) ? { cle: this.clePrix(this.brouillon.rendu!, monde.simulation!), du } : null;
    } else {
      this.rendre(h.present, cible);
      this.solder(h.present);
      // L'outil est toujours en main : l'on peut tracer de nouveau.
      if (b && !b.rendu) this.ouvrirBrouillon();
    }
    this.changer();
  }
  annuler(): void {
    if (!this.peutAnnuler) return;
    const b = this.brouillon;
    // Rien n'est tracé : c'est ce qui était déjà bâti que l'on défait, pour de bon.
    if (!b || b.rendu || this.pas <= b.pas) return this.glisser('annuler');
    this.pas--;
    this.h = annuler(this.h);
    this.aRefaire = [{ base: b.base }, ...this.aRefaire];
    this.h = passerLeTemps(this.h, this.pas === b.pas ? this.duMonde(b.monde, b.monde) : this.duMonde(reporter(b.base, this.reel, b.monde), b.monde));
    this.changer();
  }
  refaire(): void {
    if (!this.peutRefaire) return;
    const base = this.aRefaire[0]?.base;
    if (!base) return this.glisser('refaire');
    // Un tracé jamais bâti revient à bâtir.
    if (!this.brouillon) this.ouvrirBrouillon();
    const b = this.brouillon!;
    const { h } = this;
    if (this.pas === b.pas) b.base = b.monde;
    this.pas++;
    this.h = refaire(h);
    this.aRefaire = this.aRefaire.slice(1);
    this.h = passerLeTemps(this.h, this.duMonde(reporter(base, h.futur[0]!, b.monde), b.monde));
    this.changer();
  }

  /** Le nom d'un lieu suit sa pancarte dans l'historique : il part et revient avec elle. */
  private rendre(de: EtatJeu, cible: EtatJeu | undefined): void {
    if (cible) this.h = passerLeTemps(this.h, rendreNoms(de, this.reel, cible));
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
    const r = reglerHeure(this.reel, heure);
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
    this.suspension = { avant: this.reel.horloge.vitesse, relancee: false };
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
    const { vitesse } = this.reel.horloge;
    this.reglerVitesse(vitesse ? 0 : this.avantPause);
  }
  private poserVitesse(v: number): void {
    const { vitesse } = this.reel.horloge;
    if (!v && vitesse) {
      this.avantPause = vitesse;
      this.pauseRetenue?.(vitesse);
    }
    const r = reglerVitesse(this.reel, v);
    this.vraiment(() => { if (r.ok) this.h = pousser(this.h, r.etat); });
    this.changer();
  }

  enregistrerPlan(maisonId: string, nom: string): string | null {
    const r = enregistrerPlan(this.plans, this.reel, maisonId, nom);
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
    const { compteur = 0 } = this.reel;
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

/** Ce que l'on enlève ne fait pas changer le numéro des autres lieux, et un lieu qui s'en va emporte son nom. */
const tenirLesNoms = (avant: EtatJeu, apres: EtatJeu): EtatJeu => oublierNoms(avant, suivreNumeros(avant, apres));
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
