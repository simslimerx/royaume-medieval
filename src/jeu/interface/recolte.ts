import { CHASSE_BRANCHEE } from './ajouts';
import { type Case, contourCible, contourMaison, contourNature, jourDe, natureSous, pieceSous, quoiSous, sauvageDe } from '../../modele';
import type { Vec } from '../../rendu/contrat';
import {
  type Alerte, type IdCulture, creerPre, garderBetes, enclosA, etablesDe, regionEnclos, candidatEnclos, ABRIS, lireSoif, champs, changerCulture, perteSiChange, alternatives, choisirAlternative, ID_JOUEUR, RAISONS_PROMENADE, terrasser, creuser as creuserRoche, actionsRoche, actionsSur, alertes, avisJoueur, besoinsActifs, caravane, chantierDe, creerChamp, designer, designerZone, estCouverte, estFait, gens, joursDeNourriture, lettres, lireCommerce, ordonner, recolteActive, soucheSous, tachesMarquees,
  finirLaHalte,
  HALTE_ORDRE,
  prolongerLaHalte,
  quitterLEtal,
  sArreterALEtal,
  litADonner, lireRuines,
} from './lectures';
import { Ecartees } from './ecartees';
import { lireFile } from './file';
import { EMPRISE } from '../../simulation/donnees/caravane';
import { EAU } from '../../simulation/donnees/eau';
import { EMPRISE_HALTE } from '../../rendu/chantiers';
import type { EtatJeu } from '../contrat';
import { MEUBLES } from '../../donnees/meubles';
import { type Offre, nomCulture, offresVivres } from './vivres';
import { offresCiel } from './ciel';
import type { Travail } from './outils/pinceau';
import { beteSous, demandePointee, ouEstBete } from './betes';
import { ouEstLeSac, sacSous } from './sac';
import { creuxSous } from './creux';
import { type TasTouche, enPlein, estDessous, ouEstLeTas, sansMarque, tasSous } from './tas';
import { preSous, vueEnclos } from './elevage';
import { SEUIL_GLISSER } from './gestes';
import { type PastilleDeLit, contoursDesLits, pastillesDesLits } from './lits';
import { creuseeSous, creusementSous } from './mine';
import { offreReparer } from './entretien';
import { ruineSous } from './vieillir';
import { offreOutil } from './outillage';
import { avecLieu, zoneSous } from './lieux';
import { type CibleAgir, type Fiche, colletSous, ficheDe, fichePour, semerQuandMeme, tropTard } from './fiches';
import { repereSous } from './reperes';
import type { EcranRoyaume } from './royaume/rubriques';
import type { Session } from './session';
import { tourDesCases } from '../moteur/limites';

/**
 * Agir sur le monde : on touche un arbre, un chantier, un champ, un feu, un lit ou le personnage, une petite carte (`fiches.ts`) dit ce
 * qu'on peut en faire. Tout le reste (y aller, travailler, rapporter, reprendre) appartient à la simulation. Rien ici ne s'annule avec le
 * bouton Annuler : un ordre s'arrête depuis la même carte. C'est aussi ici que l'on écoute les alertes, deux fois par seconde.
 */

/** Écart entre deux relectures de l'état (s). */
const LIRE = 0.5;
/** Le temps que la carte aille jusqu'à quelqu'un (s). */
const PRESENTER = 0.7;
/** Une chose touchée reste entourée ce temps-là (s). */
const NOMMER = 2.4;
/** Une même alerte ne se redit pas avant ce délai (s). */
const REDIRE = 300;
/** Doigt autour d'une souche ou d'un objet posé (px), et autour du personnage (px, et m de près). */
const PORTEE = 12;
const PORTEE_LUI = 13;
const PRES_DE_LUI = 0.45;
/** Au-delà (s), ce n'est plus le même doigt. */
const TENU = 3;
/** Les premiers pas ne se montrent plus après tant de jours, si l'essentiel est fait : un toit, un feu, un lit, de quoi manger. */
const JOURS_DEBUT = 20;
const VIVRES_SURS = 20;
/** On ne cherche si un champ attend « Semer quand même » que de temps en temps (s) : il faut essayer l'ordre. */
const TARD = 3;
/** Ces lignes ouvrent une page, ou mènent quelque part : le voir suffit. */
const PAGES: ReadonlySet<string> = new Set(['battant', 'barrer', 'abandonner', 'supprimer', 'conditions', 'travaux', 'salaire', 'renvoyer', 'avis', 'commerce', 'marchand', 'quantites', 'pancarte']);

/** Niveau gagné ou perdu, rang proposé, fête à donner, fortune qui baisse : une page le raconte, l'annonce y mène. */
/** Une bête se touche à un doigt près (px) : elle est petite, et elle bouge. */
const PORTEE_GIBIER = 24;
const AU_RANG = /^(?:niveau:|rang:|fete$|sous_le_seuil$)/;

type Rendu = { ok: true; etat: EtatJeu; avis?: string } | { ok: false; raison: string };

export interface EtapeDebut {
  id: 'maison' | 'abri' | 'puits' | 'lit' | 'feu' | 'champ';
  fait: boolean;
  /** Posé, mais pas encore bâti. */
  enCours: boolean;
  /** Pas encore possible : ce qu'il faut d'abord. */
  attend?: string;
}
/** Les premiers pas d'un nouveau venu, et où il en est ; null hors de ses débuts (Atelier, pays d'avant, ou une fois passés ces jours). */
export function debuts(etat: EtatJeu): EtapeDebut[] | null {
  if (!besoinsActifs(etat) || etat.simulation!.grace !== undefined) return null;
  const abris = etat.exterieurs.filter((e) => Object.hasOwn(ABRIS, e.type));
  const feux = etat.meubles.filter((m) => MEUBLES[m.type]?.categorie === 'cuisson');
  // On arrive avec une maison en pièces : la monter est le premier pas ; sans caravane, une hutte.
  const enPieces = !!etat.simulation!.caravane;
  const abri = (!enPieces && abris.some((e) => estFait(etat, e.id))) || etat.maisons.some((m) => estCouverte(etat, m));
  const feu = feux.some((m) => estFait(etat, m.id));
  // Une fois à couvert, le lit tout monté sort de la caravane.
  const lits = etat.meubles.filter((m) => MEUBLES[m.type]?.categorie === 'lit');
  const couche = lits.some((m) => estFait(etat, m.id));
  const lit: EtapeDebut[] = enPieces ? [{ id: 'lit', fait: couche, enCours: !couche && lits.length > 0, ...(!abri && { attend: 'quand le toit sera posé' }) }] : [];
  // Là où l'on a soif, un puits à soi : l'eau presse, juste après le toit. Une rive ne le coche pas.
  const puits = etat.exterieurs.filter((e) => EAU.puits.includes(e.type));
  const creuse = puits.some((e) => estFait(etat, e.id));
  const boire: EtapeDebut[] = etat.simulation!.soif ? [{ id: 'puits', fait: creuse, enCours: !creuse && puits.length > 0 }] : [];
  // Passé les premiers jours, il s'efface ; mais pas tant qu'il manque de quoi passer l'hiver.
  const vivres = etat.simulation!.parcelles.length > 0 || joursDeNourriture(etat) >= VIVRES_SURS;
  if (jourDe(etat) >= JOURS_DEBUT && abri && feu && (!enPieces || couche) && vivres && (!boire.length || creuse || lireSoif(etat)?.eau)) return null;
  return [
    { id: enPieces ? 'maison' : 'abri', fait: abri, enCours: !abri && ((!enPieces && abris.length > 0) || etat.maisons.length > 0) }, ...boire, ...lit, { id: 'feu', fait: feu, enCours: !feu && feux.length > 0 },
    { id: 'champ', fait: etat.simulation!.parcelles.length > 0, enCours: false },
  ];
}

/** Il lui reste un premier pas à faire : la pastille « Débuts » est encore là, panneau ouvert ou replié. */
export const aSesDebuts = (etat: EtatJeu): boolean => debuts(etat)?.some((e) => !e.fait) ?? false;

/** Ce sur quoi l'on pose un tas : là, il gagne même quand le doigt tombe juste à côté. */
const SOLS = ['parcelleId', 'preId', 'enclosId', 'maisonId', 'roche', 'point'] as const;

export class Recolte {
  /** Ce que montre la petite carte ; ne compte que si son tiroir est ouvert. */
  private cible: CibleAgir | null = null;
  private ici: Vec | undefined;
  /** Travaux demandés, à marquer sur la carte. */
  travaux: readonly { x: number; y: number; part: number; rang?: number }[] = [];
  /** L'alerte qui reste affichée tant qu'elle dure : la plus grave, ou celles qui décident du premier hiver. */
  grave: Alerte | null = null;
  /** Celles que le joueur a écartées d'un geste ; la page y branche de quoi les retenir. */
  ecartees = new Ecartees();
  /** Écartées, et graves : elles laissent une trace à l'écran. */
  cachees: readonly Alerte[] = [];
  private dernieres: readonly Alerte[] = [];
  /** Écarte l'alerte affichée : la suivante prend sa place. */
  ecarter(): void {
    if (!this.grave) return;
    this.ecartees.ecarter(this.grave, this.etat.simulation?.pas ?? 0);
    this.montrerLaPire(this.dernieres);
  }
  /** Remontre les alertes graves que l'on avait écartées. */
  remontrer(): void {
    for (const a of this.cachees) this.ecartees.rappeler(a.id);
    this.montrerLaPire(this.dernieres);
  }
  /** Une lettre attend d'être lue : son identifiant. */
  lettre: string | null = null;
  /** Un champ qu'il ne sèmera pas de lui-même, trop tard dans l'année : la phrase, et de quoi le lui demander quand même. */
  tard: { parcelleId: string; phrase: string } | null = null;
  /** L'alerte affichée se règle en posant un meuble : elle porte alors ce bouton. */
  get aPoser(): NonNullable<Alerte['poser']> | null {
    return this.grave?.poser ?? null;
  }
  /** Une annonce avec son bouton : arroser, tout ranger… */
  offre: (Offre & { page?: EcranRoyaume }) | null = null;
  private readonly remises = new Map<string, number>();
  /** `oui` : fait ce qu'elle propose ; sinon, on n'en reparle pas de sitôt. */
  repondreOffre(oui: boolean): void {
    const { offre } = this;
    if (!offre) return;
    // La bulle d'avant n'a plus lieu d'être : sinon la confirmation ne se dirait pas.
    const { ordre } = offre;
    if (oui && ordre) this.s.sansTrace(() => { if (this.appliquer(ordre(this.etat)) && offre.dit && !this.s.message) this.s.avis(offre.dit); });
    else if (oui) this.s.nouvelleAction();
    // Ce qui se lit dans une page ne se redit pas tant que cela dure.
    this.remises.set(offre.cle, offre.page ? Infinity : this.heure);
    this.offre = null;
    this.s.version++;
    if (oui && offre.page) this.s.ouvrirRoyaume(offre.page);
  }
  private proposer(liste: readonly Alerte[]): void {
    const range = liste.find((a) => a.id === 'tout_ranger');
    for (const [cle, quand] of this.remises) if (quand === Infinity && !liste.some((a) => a.id === cle)) this.remises.delete(cle);
    const offres: NonNullable<Recolte['offre']>[] = [...offreOutil(liste.find((a) => a.action), this.etat), ...offresVivres(this.etat), ...offresCiel(this.etat, liste), ...liste.filter((a) => a.id.startsWith('betes_depart:')).map((a) => ({ cle: a.id, texte: a.phrase, bouton: 'Garder', refus: 'Laisser partir', dit: 'On les garde.', ordre: (e: EtatJeu) => garderBetes(e, a.id.split(':')[2]!), ...(a.ou && { ou: a.ou }) })), ...offreReparer(liste.find((a) => a.id.startsWith('reparer:')), this.etat), ...(range ? [{ cle: 'tout_ranger', texte: range.phrase, bouton: 'Tout ranger', dit: 'Ton personnage va tout rentrer.', ordre: (e: EtatJeu) => ordonner(e, ID_JOUEUR, { genre: 'ranger' }) }] : []),
      ...liste.filter((a) => AU_RANG.test(a.id)).map((a) => ({ cle: a.id, texte: a.phrase, bouton: 'Voir', page: 'Mon rang' as const }))];
    // Ses premiers jours : la maison d'abord. Une chose à la fois.
    const debute = debuts(this.etat)?.[0]?.fait === false;
    const o = offres.find((x) => !(debute && x.patiente) && !this.ecartees.a(x.cle) && this.heure - (this.remises.get(x.cle) ?? -Infinity) > REDIRE) ?? null;
    if (o?.cle === this.offre?.cle && o?.texte === this.offre?.texte) return;
    this.offre = o;
    this.s.version++;
  }
  /** Le prochain toucher désigne un endroit : où conduire, où attacher. */
  pointage: ReturnType<typeof demandePointee> = null;
  /** Au pied de chaque lit que l'on voit, l'initiale de son dormeur. La même liste tant que rien ne change. */
  lits: readonly PastilleDeLit[] = [];
  pointer(p: Vec): void {
    const { pointage: d } = this;
    if (!d) return;
    // Un refus laisse choisir un autre endroit.
    this.s.nouvelleAction();
    if (this.appliquer(d.faire(this.etat, p))) {
      this.pointage = null;
      if (!this.s.message) this.s.avis(d.dit);
    }
    this.s.version++;
  }
  /** Quelqu'un attend le joueur : un journalier, ou le marchand à son étal. */
  visiteur: { personneId: string; texte: string; ou: Vec } | null = null;
  private readonly recus = new Set<string>();
  /** Le personnage va voir le marchand : Commerce s'ouvre quand il arrive. */
  private arrete = false;
  /** Commerce l'a retenu devant l'étal, depuis que la page est ouverte. */
  private retenu = false;
  private versMarchand: { id: string; ordres: ReadonlySet<string> } | null = null;
  private readonly laisses = new Set<string>();
  private prochainTard = 0;
  /** Cases de champ couvertes au dernier coup d'œil. */
  private couvertes: number | null = null;
  private tour = false;
  private attente = 0;
  private montre = '';
  private heure = 0;
  private readonly dites = new Map<string, number>();

  constructor(private readonly s: Session) {}

  private get etat(): EtatJeu {
    return this.s.partie.etat;
  }
  get active(): boolean {
    return recolteActive(this.etat);
  }
  get ouverte(): CibleAgir | null {
    return this.s.tiroir === 'recolte' || this.s.roulette.ouverte || this.vise > 0 ? this.cible : null;
  }
  /** L'atelier dont la fenêtre est ouverte, ou le serait ; null : une autre chose. */
  get atelier(): string | null {
    return null;
  }
  /** Temps qu'il reste à entourer la chose qu'on vient de toucher (s). */
  private vise = 0;

  /** Une maison pas encore finie, touchée n'importe où : son chantier se montre. */
  maison(maisonId: string): CibleAgir | null {
    return this.active && chantierDe(this.etat, maisonId) ? { maisonId } : null;
  }
  /** La maison en chantier à cet endroit ; `nue` : seulement si elle n'a pas encore de toit, rien d'autre ne pouvant alors répondre. */
  private chantierSous(p: Vec, nue = false): CibleAgir | null {
    const m = pieceSous(this.etat, p)?.maison;
    return m && !(nue && estCouverte(this.etat, m)) ? this.maison(m.id) : null;
  }
  /** Sans toit, une maison en chantier répond avant ses portes et son futur toit. */
  maisonNue(p: Vec): CibleAgir | null {
    return this.chantierSous(p, true);
  }
  /** Le tas posé à terre sous le doigt. */
  tasSous(p: Vec): TasTouche | null {
    const { etages, camera } = this.s;
    return this.active ? tasSous(this.etat, p, camera.metres(PORTEE / 2), this.s.toitsOuverts(), etages.n < -1 ? etages.n : undefined) : null;
  }
  /** Où l'on voit cette personne, à cet instant. */
  ouEst(id: string): Vec | null {
    const g = gens(this.etat).find((x) => x.id === id);
    return g ? { x: g.x, y: g.y } : null;
  }
  /** Qui était sous le doigt quand il s'est posé : en marche, il fait un bon mètre avant que l'appui soit long. */
  private tenu: { id: string; p: Vec; heure: number } | null = null;
  /** De même pour une bête sauvage : elle trotte pendant que l'on tient le doigt. */
  private vue: { id: string; p: Vec; heure: number } | null = null;
  private gibier(p: Vec): string | null {
    const { vue, s } = this;
    if (!CHASSE_BRANCHEE) return null;
    if (vue && this.heure - vue.heure < TENU && Math.hypot(vue.p.x - p.x, vue.p.y - p.y) < s.camera.metres(SEUIL_GLISSER + 1)) return vue.id;
    return s.gibierSous(p, s.camera.metres(PORTEE_GIBIER));
  }
  retenir(p: Vec): void {
    this.tenu = this.vue = null;
    if (!this.active || this.s.dictee.qui) return;
    const lui = this.s.promeneur.ou();
    const id = lui && this.touche(lui, p) ? ID_JOUEUR : this.autreSous(p)?.id;
    if (id) this.tenu = { id, p, heure: this.heure };
    const g = id ? null : this.gibier(p);
    if (g) this.vue = { id: g, p, heure: this.heure };
  }
  private touche(g: Vec, p: Vec): boolean {
    return Math.hypot(g.x - p.x, g.y - p.y) < Math.max(PRES_DE_LUI, this.s.camera.metres(PORTEE_LUI));
  }
  /** Quelqu'un d'autre que le joueur, à cet endroit. Un toit fermé cache qui est dessous. */
  private autreSous(p: Vec): ReturnType<typeof gens>[number] | undefined {
    const ouverts = this.s.toitsOuverts();
    const pres = (g: Vec): number => Math.hypot(g.x - p.x, g.y - p.y);
    return gens(this.etat).filter((g) => g.id !== ID_JOUEUR && !g.famille && !this.s.niveaux.cache(g) && !(g.lieu === 'dedans' && g.maisonId && !ouverts.includes(g.maisonId)) && this.touche(g, p)).sort((a, b) => pres(a) - pres(b))[0];
  }
  /** Le collet dont on touche le repère (px) : il passe avant l'arbre qui le cache, mais pas avant quelqu'un de plus près du doigt. */
  repere(ecran: Vec, partout = false): CibleAgir | null {
    if (!this.active) return null;
    const lui = this.s.promeneur.ou();
    const c = repereSous(this.s, ecran, [...(lui ? [lui] : []), ...gens(this.etat).filter((g) => g.id !== ID_JOUEUR && g.lieu !== 'dedans')], partout);
    return c && { point: { x: c.x, y: c.y } };
  }
  /** Ce qui a une petite carte à cet endroit, ou null. */
  sous(p: Vec, portee: number): CibleAgir | null {
    if (!this.active) return null;
    const { etat, s } = this;
    const permis = (c: CibleAgir): CibleAgir | null => (ficheDe(etat, c) ? c : null);
    // Quand on montre un travail à quelqu'un, les gens ne cachent pas ce qu'on désigne.
    const montre = !!s.dictee.qui;
    const lui = montre || s.niveaux.cache({ auNiveau: etat.simulation?.personnes.find((q) => q.id === ID_JOUEUR)?.auNiveau ?? 0 }) ? null : s.promeneur.ou();
    const tas = this.tasSous(p);
    // Il dort : le doigt tenu sur son lit parle du lit.
    if (lui && !(tas && enPlein(tas)) && etat.simulation!.personnes.find((q) => q.id === ID_JOUEUR)?.activite.genre === 'dormir') {
      const lit = quoiSous(etat, p, { tolerance: 0, genres: ['meuble'], toitsOuverts: s.toitsOuverts() }).find((c) => c.genre === 'meuble' && permis({ meubleId: c.meubleId }));
      if (lit?.genre === 'meuble') return { meubleId: lit.meubleId };
    }
    const { tenu } = this;
    // Le même doigt, au même endroit : celui qu'il a touché en se posant, même s'il a marché depuis.
    const retenu = tenu && !montre && this.heure - tenu.heure < TENU && Math.hypot(tenu.p.x - p.x, tenu.p.y - p.y) < s.camera.metres(SEUIL_GLISSER + 1) ? tenu.id : null;
    if (lui && (retenu === ID_JOUEUR || (!retenu && this.touche(lui, p)))) {
      // Il travaille à cet arbre : c'est l'arbre que l'on veut, pour arrêter ou voir où il en est. Ses jauges mènent à lui.
      const [dessous] = natureSous(etat, p, { tolerance: 0 });
      const sien = dessous?.genre === 'sauvage' && etat.simulation!.taches.some((x) => x.sauvageId === dessous.sauvageId);
      return permis(sien ? { sauvageId: dessous.sauvageId } : { personneId: ID_JOUEUR });
    }
    const tous = gens(etat);
    // Toute la halte du marchand répond pour lui.
    const autre = montre ? undefined : (retenu ? tous.find((g) => g.id === retenu) : this.autreSous(p))
      ?? tous.find((g) => g.halte && p.x > g.halte.x + EMPRISE_HALTE.x0 && p.x < g.halte.x + EMPRISE_HALTE.x1 && p.y > g.halte.y + EMPRISE_HALTE.y0 && p.y < g.halte.y + EMPRISE_HALTE.y1);
    if (autre) return permis({ personneId: autre.id });
    const attelee = montre ? null : beteSous(etat, p);
    if (attelee) return attelee;
    const gibier = this.gibier(p);
    // Une bête qui passe devant un tas ne prend pas la place du menu de ce tas.
    if (gibier && !(tas && enPlein(tas)) && permis({ gibierId: gibier })) return { gibierId: gibier };
    const sac = montre ? null : sacSous(etat, p, s.camera.metres(PORTEE / 2));
    if (sac) return sac;
    const pose = colletSous(etat, p);
    if (pose) return { point: { x: pose.x, y: pose.y } };
    const c0 = caravane(etat);
    if (c0 && p.x > c0.x + EMPRISE.chariot.x0 && p.x < c0.x + EMPRISE.chariot.x1 && p.y > c0.y + EMPRISE.chariot.y0 && p.y < c0.y + EMPRISE.chariot.y1) return { caravane: true };
    // Un tas posé là passe devant ce qui est dessous, et le même menu montre les deux. Un doigt juste à côté va d'abord à un arbre, un meuble, un objet.
    if (!tas) return this.terreSous(p, portee);
    const dessous = this.terreSous(p, portee);
    return dessous && !enPlein(tas) && !SOLS.some((c) => c in dessous) ? dessous : { tasId: tas.tasId, ...(dessous && { dessous }) };
  }
  /** Ce qui est là sans être posé par terre : la nature, un meuble, un objet, un chantier, un champ, un enclos, la roche. */
  private terreSous(p: Vec, portee: number): CibleAgir | null {
    const { etat, s } = this;
    const permis = (c: CibleAgir): CibleAgir | null => (ficheDe(etat, c) ? c : null);
    const souche = soucheSous(etat, p, s.camera.metres(PORTEE));
    const [n] = natureSous(etat, p, { tolerance: s.camera.metres(portee) });
    // Une souche peut se trouver sous les feuilles d'un voisin : le pied de l'arbre passe d'abord, puis la souche, puis les feuilles.
    const pied = n?.genre === 'sauvage' ? sauvageDe(etat, n.sauvageId) : null;
    if (souche && !(pied && Math.hypot(pied.x - p.x, pied.y - p.y) < 0.6)) return { marqueId: souche };
    if (n) return n.genre === 'sauvage' ? permis({ sauvageId: n.sauvageId }) : null;
    for (const c of quoiSous(etat, p, { tolerance: s.camera.metres(PORTEE / 2), genres: ['meuble', 'exterieur'], toitsOuverts: s.toitsOuverts() })) {
      const x = c.genre === 'meuble' ? permis({ meubleId: c.meubleId }) : c.genre === 'exterieur' ? permis({ exterieurId: c.exterieurId }) : null;
      if (x) return x;
    }
    const chantier = this.chantierSous(p);
    if (chantier) return chantier;
    const [cx, cy] = [Math.floor(p.x), Math.floor(p.y)];
    const champ = etat.simulation!.parcelles.find((x) => x.exterieurId === undefined && x.cases.some((k) => k.x === cx && k.y === cy));
    if (champ) return { parcelleId: champ.id };
    const pre = preSous(etat, p);
    if (pre) return { preId: pre };
    const enclos = enclosA(etat, p);
    if (enclos) return { enclosId: enclos };
    const ruine = ruineSous(etat, p);
    if (ruine) return { ruineId: ruine.id };
    if (actionsRoche(etat, p).length || creusementSous(etat, p) || creuseeSous(etat, p)) return permis({ roche: p });
    if (creuxSous(etat, p)) return permis({ point: p });
    // La berge se touche ; un pré ou un sous-bois demande un appui long, car toucher le sol y envoie le personnage.
    return actionsSur(etat, { point: p }).some((a) => a.id === 'argile' || a.id === 'pecher') ? { point: p } : null;
  }
  /** Construire : le champ ou le pré sous ce point. */
  champSous(p: Vec): { parcelleId: string } | { preId: string } | null {
    if (!this.active) return null;
    const [x, y] = [Math.floor(p.x), Math.floor(p.y)];
    const champ = this.etat.simulation!.parcelles.find((q) => q.exterieurId === undefined && q.cases.some((k) => k.x === x && k.y === y));
    const pre = champ ? null : preSous(this.etat, p);
    return champ ? { parcelleId: champ.id } : pre ? { preId: pre } : null;
  }
  /** Appui long sur un sol nu : ce qu'on peut y ramasser. */
  sol(p: Vec): CibleAgir | null {
    return this.active && !pieceSous(this.etat, p) && (actionsSur(this.etat, { point: p }).length || candidatEnclos(this.etat, p) || zoneSous(this.etat, p)) ? { point: p } : null;
  }
  /** `ici` : l'endroit touché. */
  ouvrir(c: CibleAgir, ici?: Vec): void {
    // Une fenêtre s'ouvre entière : le nom que l'on écrivait dans la précédente est oublié.
    this.s.nommer.edition = null;
    this.choisir(c, ici);
    this.detailler();
  }
  /** Les menus traversés pour arriver à celui-ci. */
  private pile: { cible: CibleAgir; ici: Vec | undefined }[] = [];
  get peutReculer(): boolean {
    return this.pile.length > 0;
  }
  /** Un menu dans le menu : « Que semer ? », « Plat du jour ». */
  entrer(vers: CibleAgir): void {
    if (this.cible) this.pile.push({ cible: this.cible, ici: this.ici });
    this.cible = vers;
    this.montre = '';
  }
  reculer(): void {
    const d = this.pile.pop();
    if (d) [this.cible, this.ici] = [d.cible, d.ici];
    this.montre = '';
  }
  private choisir(c: CibleAgir, ici?: Vec): void {
    this.pile = [];
    this.cible = c;
    this.ici = ici;
    this.montre = '';
  }
  /** La fiche à lire, en bas : le devis d'un chantier, un champ, ses jauges. */
  detailler(): void {
    const vers = this.lire()?.details;
    if (vers) return this.s.ouvrirRoyaume(vers.onglet, vers.sujet);
    this.s.ouvrir('recolte');
  }
  /** Un toucher simple : son nom, et comment agir, sans rien ouvrir. */
  nommer(c: CibleAgir, ici: Vec): void {
    this.choisir(c, ici);
    const f = this.lire();
    if (!f) return;
    this.vise = NOMMER;
    const en = f.lignes.find((l) => l.sorte === 'demandee' && l.bouton === 'Arrêter');
    this.s.avis(`${f.titre}.${en ? ` ${en.nom} : ${en.detail.charAt(0).toLowerCase()}${en.detail.slice(1).replace(/\.$/, '')}.` : ''}${this.apprendre() ? (this.s.souris ? ' Clic droit pour agir.' : ' Tiens le doigt pour agir.') : ''}`, 'info', true);
  }
  /** Faut-il encore apprendre le geste ? Fourni par la page, qui s'en souvient. */
  apprendre: () => boolean = () => true;
  /** Le doigt tenu : le petit menu de cette chose ; `tenue` : il est encore posé. Faux s'il n'a rien à proposer. */
  derouler(c: CibleAgir, ici: Vec, ecran: Vec, modifiable: boolean, tenue = true): boolean {
    this.choisir(c, ici);
    this.s.ouvrir(null);
    // Sur lui-même : ce qu'il fait, et ce qui l'attend.
    if ('personneId' in c && c.personneId === ID_JOUEUR) {
      this.s.montrerFile(true);
      this.s.vibrer(12);
      return true;
    }
    return this.s.roulette.ouvrir(ecran, modifiable, tenue);
  }
  /** Ces lignes-là se voient toutes seules : rien à confirmer. */
  muette(id: string): boolean {
    id = sansMarque(id);
    return PAGES.has(id) || id.startsWith('semer-') || id === 'toit' || id === 'maison' || id === 'lit' || id === 'ici' || id === 'montrer' || id === 'conduire' || id === 'charger-la' || id === 'sac-deplacer' || id === 'bete-attacher' || id.startsWith('pinceau-') || (id.startsWith('roche-') && id !== 'roche-prospecter');
  }
  /** Ce que montre la petite carte ; null si la chose n'est plus là. */
  lire(): Fiche | null {
    const { cible, ici } = this;
    const { qui } = this.s.dictee;
    // Un tas et ce qui est dessous : c'est la maison ou le poulailler dessous qui s'ouvre.
    const lieu = cible && 'tasId' in cible && cible.dessous ? cible.dessous : cible;
    const f = cible && ficheDe(this.etat, cible, { ...(ici && { ici }), ouvert: 'maisonId' in lieu! ? this.s.toits.has(lieu.maisonId) : this.poulaillers(lieu!).some((id) => this.s.toits.has(id)) });
    // On parle à quelqu'un : ce que l'on touche est pour lui, sauf les gens.
    if (f && qui && cible && !('personneId' in cible)) return fichePour(this.etat, f, qui, ici);
    return cible ? avecLieu(this.etat, cible, f) : f;
  }

  /** Les poulaillers dont parle cette fiche, et l'étable : celui que l'on a touché, sinon tous ceux de l'enclos. */
  private poulaillers(c: CibleAgir): string[] {
    const { exterieurs } = this.etat;
    if ('exterieurId' in c) return exterieurs.some((e) => e.id === c.exterieurId && e.type === 'poulailler') ? [c.exterieurId] : [];
    return 'enclosId' in c ? [...(vueEnclos(this.etat, c.enclosId)?.poulaillers ?? [])].concat([...new Set(etablesDe(this.etat, c.enclosId).map((x) => x.maisonId))]) : [];
  }
  /** Un petit menu qui n'est pas né d'un toucher sur la carte : au milieu, en bas. */
  ouvrirMenu(c: CibleAgir): void {
    const z = this.s.camera.zone;
    this.choisir(c);
    this.s.roulette.ouvrir({ x: (z.x0 + z.x1) / 2, y: z.y1 - 4 }, false, false);
  }
  /** Le bouton d'une ligne : demande ce travail, ou l'arrête. */
  faire(id: string): void {
    const c = this.cible;
    if (estDessous(id) && c && 'tasId' in c && c.dessous) {
      // Une ligne de ce qui est sous le tas : c'est de cela que l'on parle, le temps de le faire.
      const { dessous } = c;
      this.cible = dessous;
      this.faire(sansMarque(id));
      if (this.cible === dessous) this.cible = c;
      return;
    }
    const l = this.lire()?.lignes.find((x) => x.id === id);
    if (!l) return;
    this.s.nouvelleAction();
    if (l.vers) {
      // Depuis la fiche du bas : l'autre menu s'ouvre au milieu de la carte.
      const z = this.s.camera.zone;
      this.s.ouvrir(null);
      this.entrer(l.vers);
      return void this.s.roulette.ouvrir({ x: (z.x0 + z.x1) / 2, y: z.y1 - 4 }, false, false);
    }
    if (l.page) return this.s.ouvrirRoyaume(l.page.onglet, l.page.sujet);
    const { lieu } = this.lire() ?? {};
    if (l.geste === 'pancarte') return void (lieu && this.s.nommer.planter(lieu.cle));
    if (l.question && l.ordre) {
      const { question: q, ordre } = l;
      return this.demander(q.titre, q.texte, l.bouton, () => { if (this.appliquer(ordre(this.etat)) && q.fait && !this.s.message) this.s.avis(q.fait); });
    }
    const { cible: c0 } = this;
    if (l.geste === 'maison') this.s.prendreMaison();
    else if (l.geste === 'lit') this.s.prendreLit();
    else if (l.geste === 'semer' && l.culture && c0 && 'semer' in c0) this.choisirCulture(l.culture, c0.semer);
    else if (l.geste === 'terre') this.s.prendreTerre(id === 'pinceau-remblayer' ? 'remblayer' : id === 'pinceau-pre' || id === 'semer-pre' ? 'pre' : 'creuser');
    else if (l.geste === 'roche') this.s.prendreTerre(id === 'roche-galerie' ? 'galerie' : id === 'roche-carriere' ? 'carriere' : 'salle');
    else if (l.geste === 'pointer' && c0 && ('beteId' in c0 || 'charretteId' in c0 || 'caravane' in c0 || 'sacId' in c0 || 'personneId' in c0)) {
      const d = demandePointee(id, c0);
      if (d) this.pointage = d;
      // Sous un toit fermé, on ne verrait pas les lits à toucher.
      if (d?.lits) for (const m of new Set(this.etat.meubles.flatMap((f) => (f.maisonId !== null && litADonner(this.etat, f.id) ? [f.maisonId] : [])))) if (!this.s.toits.has(m)) this.s.basculerToitDe(m);
      this.s.ouvrir(null);
    }
    else if (l.geste === 'battant' && c0 && 'battantId' in c0) this.s.basculerPorte(c0.battantId);
    else if (l.geste === 'rencontre' && c0 && 'personneId' in c0) this.s.maFamille.ouvrir(c0.personneId);
    else if (l.geste === 'barrer' && c0 && 'battantId' in c0) this.s.barrer(c0.battantId);
    else if (l.geste === 'abandonner' && c0) this.s.abandonner(c0);
    else if (l.geste === 'sol' && c0 && 'maisonId' in c0) this.s.changerPlancher('reste', c0.maisonId);
    else if (l.geste === 'autre' && c0 && 'maisonId' in c0) {
      const a = alternatives(this.etat, c0.maisonId).find((x) => `autre-${x.poste}-${x.de}` === l.id);
      if (a) this.s.appliquer(choisirAlternative(this.etat, a), false);
    }
    else if (l.geste === 'montrer') {
      if (c0 && 'personneId' in c0) this.s.dictee.montrer(c0.personneId);
    } else if (l.geste === 'toit') {
      const c = this.cible!;
      this.s.ouvrir(null);
      if ('maisonId' in c) this.s.basculerToitDe(c.maisonId);
      const p = this.poulaillers(c);
      const ouverts = p.some((x) => this.s.toits.has(x));
      for (const x of p) if (this.s.toits.has(x) === ouverts) this.s.basculerToitDe(x);
    } else if (l.dit && l.ordre) {
      if (this.appliquer(l.ordre(this.etat)) && !this.s.message) this.s.avis(l.dit(this.etat), 'info', true);
    } else if (l.ordre && this.appliquer(l.ordre(this.etat)) && id === 'marchand' && l.sorte === 'proposee' && c0 && 'personneId' in c0) {
      this.partirVers(c0.personneId);
      this.s.ouvrir(null);
    }
  }
  /** La culture d'un champ à tracer, ou d'un champ déjà là : on demande avant de perdre ce qui pousse. */
  private choisirCulture(culture: IdCulture, parcelleId: string | null): void {
    if (parcelleId === null) return this.s.prendreChamp(culture);
    const perte = perteSiChange(this.etat, parcelleId);
    const changer = (): void => { if (this.appliquer(changerCulture(this.etat, parcelleId, culture)) && !this.s.message) this.s.avis(`${nomCulture(this.etat, culture)} : ${champs(this.etat).find((c) => c.id === parcelleId)?.ensuite ? 'ce sera pour après la récolte.' : 'c’est changé.'}`); };
    if (perte?.question && champs(this.etat).find((c) => c.id === parcelleId)?.espece !== culture) this.demander('Tu perdras ce qui pousse', perte.phrase, 'Changer', changer);
    else changer();
  }
  /** Quelqu'un à qui l'on parle va à cet endroit. */
  envoyer(personneId: string, p: Vec): void {
    if (this.appliquer(ordonner(this.etat, personneId, { genre: 'aller', vers: p })) && !this.s.message) this.s.avis('Il y va.');
  }
  /** Le joueur va voir qui l'attend : l'annonce s'en va. */
  recevoir(personneId: string): void {
    this.recus.add(personneId);
    this.visiteur = null;
    this.presenter = { personneId, dans: PRESENTER };
  }
  /** Celui que l'on vient voir : son petit menu s'ouvre dès que la carte s'est arrêtée sur lui. */
  private presenter: { personneId: string; dans: number } | null = null;
  private presenterSuite(dt: number): void {
    const q = this.presenter;
    if (!q || (q.dans -= dt) > 0) return;
    this.presenter = null;
    const g = gens(this.etat).find((x) => x.id === q.personneId);
    if (!g || this.s.outil !== 'agir' || this.s.tiroir || this.s.roulette.ouverte) return;
    this.choisir({ personneId: g.id }, { x: g.x, y: g.y });
    this.s.roulette.ouvrir(this.s.camera.versEcran(g), false, false);
  }
  /** « Y aller », dans Commerce : comme « Échanger » de son petit menu. */
  allerAuMarchand(): void {
    const g = gens(this.etat).find((x) => x.etal === 'tenir');
    if (!g) return this.s.avis('Le marchand n’est plus là.');
    if (!this.appliquer(ordonner(this.etat, ID_JOUEUR, { genre: 'prevenir', personneId: g.id }))) return;
    this.partirVers(g.id);
    if (!this.s.message) this.s.avis('Ton personnage va le voir.');
  }
  /** Il part voir le marchand. On retient ses ordres d'alors : un de plus, et le joueur est passé à autre chose. */
  private partirVers(id: string): void {
    this.versMarchand = { id, ordres: new Set(this.moi()?.ordres.map((o) => o.id)) };
  }
  private moi(): NonNullable<EtatJeu['simulation']>['personnes'][number] | undefined {
    return this.etat.simulation?.personnes.find((p) => p.id === ID_JOUEUR);
  }
  /** Le joueur est passé à autre chose : un autre mode, un menu, une page, un autre ordre. */
  private ailleurs(ordres: ReadonlySet<string>): boolean {
    const { s } = this;
    const p = this.moi();
    return s.outil !== 'agir' || !!s.tiroir || s.roulette.ouverte || s.pageOuverte() || !!s.ecriture || !!s.dictee.enCours || !p || !!p.voyage || (p.activite.genre === 'se_deplacer' && p.activite.ordre === undefined) || p.ordres.some((o) => !ordres.has(o.id));
  }
  /** Devant l'étal, Commerce s'ouvre ; si le joueur a fait autre chose entre-temps, rien ne le surprend. */
  private arriverMarchand(): void {
    const v = this.versMarchand;
    if (!v) return;
    if (this.ailleurs(v.ordres)) return void (this.versMarchand = null);
    if (this.moi()!.ordres.some((o) => o.personneId === v.id)) return;
    this.versMarchand = null;
    const c = lireCommerce(this.etat);
    if (!c?.la) this.s.avis('Le marchand est reparti avant que ton personnage n’arrive.', 'info', true);
    else if (!c.raison) this.s.ouvrirRoyaume('Commerce');
  }
  /** Commerce ouvert, il reste devant l'étal ; Commerce s'ouvre et il y était déjà : il s'y arrête, une fois. Un besoin peut encore l'appeler. */
  tenirALEtal(ouvre = false): void {
    const { partie } = this.s;
    if (ouvre || !this.s.commerceOuvert()) this.arrete = false;
    if (this.s.commerceOuvert() && !this.arrete) {
      partie.vivre(sArreterALEtal(partie.etat));
      this.arrete = !!this.moi()?.activite.halte;
    }
    if (this.s.commerceOuvert()) {
      partie.vivre(prolongerLaHalte(partie.etat));
      const { halte, reste = 0 } = this.moi()?.activite ?? {};
      // Plus longue que l'heure passée auprès de quelqu'un : c'est la halte de l'étal.
      this.retenu ||= !!halte && reste > HALTE_ORDRE;
    } else if (!this.s.pageOuverte() && !this.versMarchand) partie.vivre(quitterLEtal(partie.etat));
  }
  /** La page se ferme : s'il était là pour l'étal, il reprend ce qu'il faisait, même si le marchand a remballé entre-temps ou qu'une autre page a pris la suite. */
  lacherLEtal(): void {
    const { partie } = this.s;
    partie.vivre(this.retenu ? finirLaHalte(partie.etat) : quitterLEtal(partie.etat));
    this.retenu = false;
  }
  /** Un seul buisson, depuis Construire. */
  marquerBuisson(sauvageId: string): void {
    if (this.appliquer(designer(this.etat, { genre: 'debroussailler', sauvageId }))) this.s.avis('Ton personnage ira le couper.');
  }
  /** Toute une zone peinte ; vrai si elle contient au moins un buisson. */
  marquerBuissons(cases: Iterable<Case>): boolean {
    const r = designerZone(this.etat, 'debroussailler', cases);
    if (!this.appliquer(r)) return false;
    const n = (r.ok && r.nombre) || 1;
    this.s.avis(n > 1 ? `Ton personnage ira couper ces ${n} buissons.` : 'Ton personnage ira couper ce buisson.');
    return true;
  }
  /** Un canal, un remblai, une galerie : un tracé que l'on creusera. Rien ne s'annule ici : il s'efface depuis son petit menu, ou à la gomme. */
  creuser(t: Travail, cases: Iterable<Case>): boolean {
    if (t === 'pre') {
      const r = creerPre(this.etat, cases);
      if (!this.appliquer(r)) return false;
      if (r.ok && !r.avis) this.s.avis('Ce pré donnera du foin : ton personnage le fauchera quand l’herbe sera haute.');
      return true;
    }
    if (t === 'creuser' || t === 'remblayer') {
      const r = terrasser(this.etat, t, cases);
      if (!this.appliquer(r)) return false;
      if (r.ok && !r.avis) this.s.avis(t === 'creuser' ? 'C’est tracé : ton personnage ira creuser. Tiens le doigt dessus pour l’effacer.' : 'C’est tracé : ton personnage ira combler.');
      return true;
    }
    const r = creuserRoche(this.etat, t as 'galerie' | 'carriere' | 'salle', cases);
    if (!this.appliquer(r)) return false;
    if (r.ok && !r.avis) this.s.avis('C’est tracé : ton personnage ira creuser la roche.');
    return true;
  }
  /** Un champ peint : le personnage s'en occupe de lui-même. */
  semer(cases: Iterable<Case>, culture: IdCulture): boolean {
    const r = creerChamp(this.etat, cases, culture);
    if (!this.appliquer(r) || !r.ok) return false;
    this.prochainTard = 0;
    // Trop tard cette année, ou des cases laissées : la simulation l'a déjà dit.
    const n = r.nombre ?? 1;
    // Il ne prend plus le travail qui attend : on ne promet pas qu'il ira.
    if (!r.avis) this.s.avis(this.etat.simulation?.travailSeul === false ? (n > 1 ? `Tes ${n} champs sont tracés, chacun avec sa semence.` : 'Ton champ est tracé.') : n > 1 ? `Tes ${n} champs sont tracés, chacun avec sa semence : ton personnage ira les bêcher et les semer.` : 'Ton champ est tracé : ton personnage ira le bêcher et le semer.');
    return true;
  }
  /** Avant un geste sans retour : dans le petit menu s'il est là, sinon dans une fenêtre. */
  protected demander(...q: Parameters<Session['confirmer']>): void {
    (this.s.surPlace ?? this.s.confirmer)(...q);
  }
  /** Applique un ordre : la vie des gens, donc aucun pas d'annulation. */
  appliquer(r: Rendu): boolean {
    if (this.s.traceDabord()) return false;
    if (!r.ok) {
      this.s.avis(r.raison, 'limite', true);
      return false;
    }
    this.s.partie.vivre(r.etat);
    if (r.avis) this.s.avis(r.avis, 'info', true);
    this.attente = 0;
    this.s.version++;
    return true;
  }

  /** Contours de la chose dont la carte est ouverte. */
  contours(): Vec[][] {
    if (this.pointage?.lits) return contoursDesLits(this.etat);
    return this.contoursDe(this.ouverte);
  }
  contoursDe(c: CibleAgir | null = this.cible): Vec[][] {
    const { etat } = this;
    const rond = (x: number, y: number, r: number): Vec[] => Array.from({ length: 24 }, (_, i) => ({ x: x + Math.cos((i * Math.PI) / 12) * r, y: y + Math.sin((i * Math.PI) / 12) * r }));
    if (!c) return [];
    if ('enclosId' in c) {
      const e = etat.simulation?.elevage?.enclos.find((x) => x.id === c.enclosId);
      const b = e && regionEnclos(etat, e)?.boite;
      return b ? [[{ x: b.x0, y: b.y0 }, { x: b.x1, y: b.y0 }, { x: b.x1, y: b.y1 }, { x: b.x0, y: b.y1 }]] : [];
    }
    if ('preId' in c) {
      const k = etat.simulation?.elevage?.pres.find((x) => x.id === c.preId)?.cases ?? [];
      const [x0, y0, x1, y1] = [Math.min(...k.map((q) => q.x)), Math.min(...k.map((q) => q.y)), Math.max(...k.map((q) => q.x)) + 1, Math.max(...k.map((q) => q.y)) + 1];
      return k.length ? [[{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }]] : [];
    }
    if ('caravane' in c) {
      const k = caravane(etat);
      const { x0, y0, x1, y1 } = EMPRISE.chariot;
      return k ? [[{ x: k.x + x0, y: k.y + y0 }, { x: k.x + x1, y: k.y + y0 }, { x: k.x + x1, y: k.y + y1 }, { x: k.x + x0, y: k.y + y1 }]] : [];
    }
    if ('gibierId' in c) return this.s.gibierVu(c.gibierId).map((q) => rond(q.x, q.y, Math.max(q.r, this.s.camera.metres(9))));
    if ('roche' in c) return [rond(c.roche.x, c.roche.y, 0.8)];
    if ('sacId' in c) {
      const q = ouEstLeSac(etat, c.sacId);
      return q ? [rond(q.x, q.y, 0.7)] : [];
    }
    if ('tasId' in c) {
      const q = ouEstLeTas(etat, c.tasId);
      return q ? [rond(q.x, q.y, 0.7)] : [];
    }
    if ('beteId' in c || 'charretteId' in c) {
      const q = ouEstBete(etat, c);
      return q ? [rond(q.x, q.y, 'beteId' in c ? 0.9 : 1.5)] : [];
    }
    if ('lit' in c) return this.contoursDe({ meubleId: c.lit });
    if ('battantId' in c || 'cuisine' in c || 'trousse' in c || 'outil' in c || ('semer' in c && c.semer === null)) return [];
    const parcelleId = 'parcelleId' in c ? c.parcelleId : 'semer' in c ? c.semer : null;
    if ('chose' in c) return c.chose.genre === 'maison' ? [] : [contourCible(etat, c.chose)?.points ?? []].filter((k) => k.length);
    if ('sauvageId' in c) return [contourNature(etat, { genre: 'sauvage', sauvageId: c.sauvageId })?.points ?? []].filter((k) => k.length);
    if ('exterieurId' in c) return [contourCible(etat, { genre: 'exterieur', exterieurId: c.exterieurId })?.points ?? []].filter((k) => k.length);
    if ('meubleId' in c) return [contourCible(etat, { genre: 'meuble', meubleId: c.meubleId })?.points ?? []].filter((k) => k.length);
    if ('maisonId' in c) return etat.maisons.filter((m) => m.id === c.maisonId).flatMap((m) => contourMaison(m));
    if ('ruineId' in c) return lireRuines(etat).filter((r) => r.id === c.ruineId).flatMap((r) => contourMaison(r.plan));
    if ('personneId' in c) {
      const p = this.ouEst(c.personneId);
      return p ? [rond(p.x, p.y, 0.6)] : [];
    }
    if (parcelleId !== null) {
      const champ = etat.simulation?.parcelles.find((x) => x.id === parcelleId);
      const cases = champ?.cases ?? [];
      // Un potager n'a pas de cases : c'est l'objet posé qu'on entoure.
      if (!cases.length) return champ?.exterieurId === undefined ? [] : [contourCible(etat, { genre: 'exterieur', exterieurId: champ.exterieurId })?.points ?? []].filter((k) => k.length);
      // Au ras de sa terre : le cadre d'un champ en L n'entoure pas son voisin.
      return tourDesCases(cases);
    }
    if (!('marqueId' in c)) return 'point' in c ? [rond(c.point.x, c.point.y, 0.8)] : [];
    const m = etat.simulation?.marques.find((x) => x.id === c.marqueId);
    return m ? [rond(m.x, m.y, m.rayon + 0.15)] : [];
  }

  /** À chaque image ; ne relit l'état que deux fois par seconde. */
  suivre(dt: number): void {
    this.heure += dt;
    this.presenterSuite(dt);
    if (this.vise > 0 && (this.vise -= dt) <= 0) this.s.version++;
    const { s } = this;
    // Ce que l'on trace n'est pas encore un ouvrage : ni la file, ni les alertes n'en parlent.
    const etat = s.partie.monde;
    if (this.pointage && s.outil !== 'agir') this.pointage = null;
    if ((this.attente -= dt) > 0 || !this.active) return;
    this.attente = LIRE;
    // Chaque travail demandé, avec sa place dans la file ; un chantier ou un champ n'est marqué que s'il est dans la file.
    const file = lireFile(etat);
    const rangs = new Map((file ? [...file.ensuite, ...(file.maintenant.suivi ? [file.maintenant.suivi] : [])] : []).map((l) => [l.cle, l]));
    const marques = tachesMarquees(etat).map((t) => {
      const rang = rangs.get(`t:${t.tache.id}`)?.rang;
      return { x: t.tache.x, y: t.tache.y, part: Math.round(t.avancement * 60) / 60, ...(rang && { rang }) };
    });
    const ailleurs = [...rangs.values()].filter((l) => /^[cp]:/.test(l.cle) && l.ou).map((l) => ({ ...l.ou!, part: Math.round((l.part ?? 0) * 60) / 60, ...(l.rang && { rang: l.rang }) }));
    const travaux = [...marques, ...ailleurs];
    if (JSON.stringify(travaux) !== JSON.stringify(this.travaux)) this.travaux = travaux;
    const lits = pastillesDesLits(etat, new Set(s.toitsOuverts()));
    if (JSON.stringify(lits) !== JSON.stringify(this.lits)) this.lits = lits;
    // Une fois par seconde suffit, et c'est la lecture la plus lourde.
    if ((this.tour = !this.tour)) this.ecouter(alertes(etat));
    this.surveillerChamps();
    this.arriverMarchand();
    this.tenirALEtal();
    const lettre = besoinsActifs(etat) ? (lettres(etat).find((l) => !l.lue)?.id ?? null) : null;
    if (lettre !== this.lettre) {
      this.lettre = lettre;
      s.version++;
    }
    if (this.s.tiroir !== 'recolte') return;
    const vue = this.lire();
    // L'arbre est tombé, le meuble est bâti : il n'y a plus rien à montrer.
    if (!vue) return s.ouvrir(null);
    const cle = JSON.stringify(vue);
    if (cle === this.montre) return;
    this.montre = cle;
    s.version++;
  }
  /** Un champ qui restera en friche, ou qu'un chemin vient de rogner : le joueur doit le savoir sans avoir à le toucher. */
  private surveillerChamps(): void {
    const { s, etat } = this;
    const parcelles = etat.simulation!.parcelles.filter((p) => p.exterieurId === undefined);
    // Tous champs ensemble : un champ que l'on coupe en deux n'a perdu que les cases couvertes.
    const cachees = parcelles.reduce((n, p) => n + (p.cachees?.length ?? 0), 0);
    const perdues = this.couvertes === null ? 0 : cachees - this.couvertes;
    this.couvertes = cachees;
    if (perdues > 0) s.avis(`${perdues} m² de ton champ sont sous ce que tu as peint ou bâti : ils reviendront si tu l’enlèves.`, 'limite', true);
    if (this.heure < this.prochainTard) return;
    this.prochainTard = this.heure + TARD;
    let tard: Recolte['tard'] = null;
    for (const p of besoinsActifs(etat) ? parcelles : []) {
      if (this.laisses.has(p.id) || (p.phase !== 'friche' && p.phase !== 'bechee')) continue;
      const phrase = tropTard(etat, p.id);
      if (!phrase) continue;
      tard = { parcelleId: p.id, phrase };
      break;
    }
    if (tard?.parcelleId === this.tard?.parcelleId) return;
    this.tard = tard;
    s.version++;
  }
  /** La réponse du joueur à « Trop tard pour semer… » : semer quand même, ou laisser la terre se reposer. */
  repondreTard(semer: boolean): void {
    const { tard } = this;
    if (!tard) return;
    if (semer) this.s.sansTrace(() => void this.appliquer(semerQuandMeme(this.etat, tard.parcelleId)));
    else this.laisses.add(tard.parcelleId);
    this.tard = null;
    this.prochainTard = 0;
    this.s.version++;
  }
  /** Cette phrase vient-elle d'être dite, ou l'a-t-elle déjà été ? Pour ce qui ne se redit pas de la partie. */
  dejaDite(phrase: string): boolean {
    if (this.dites.has(phrase)) return true;
    this.dites.set(phrase, this.heure);
    return false;
  }
  /** Celle que l'on affiche, sans celles que l'on a écartées. */
  private montrerLaPire(liste: readonly Alerte[]): void {
    this.dernieres = liste;
    const la = liste.filter((a) => !this.ecartees.a(a.id));
    const grave = la.find((a) => a.niveau === 'grave') ?? la.find((a) => a.id === 'feu_de_toit') ?? la.find((a) => ['toit', 'nourriture', 'feu'].includes(a.id)) ?? la.find((a) => a.poser) ?? la.find((a) => a.id === 'entrepots') ?? null;
    const cachees = liste.filter((a) => a.niveau === 'grave' && this.ecartees.a(a.id));
    if (grave?.phrase === this.grave?.phrase && grave?.id === this.grave?.id && grave?.court?.titre === this.grave?.court?.titre && grave?.court?.etat === this.grave?.court?.etat && cachees.map((a) => a.phrase).join() === this.cachees.map((a) => a.phrase).join()) return;
    [this.grave, this.cachees] = [grave, cachees];
    this.s.version++;
  }
  /** Chaque alerte se dit une fois quand la bulle est libre ; la plus grave reste affichée tant qu'elle dure. */
  private ecouter(liste: readonly Alerte[]): void {
    const { s, etat } = this;
    this.proposer(liste);
    this.ecartees.suivre(liste, etat.simulation?.pas ?? 0);
    this.montrerLaPire(liste);
    const { grave } = this;
    const v = liste.find((a) => a.personneId && a.ou && (a.id === 'marchand' || a.id.startsWith('journalier:')) && !this.recus.has(a.personneId));
    // Une famille attend une réponse : elle passe devant un journalier, et reste annoncée tant qu'on ne lui a pas répondu.
    const f = liste.find((a) => a.familleId && a.ou && /^famille(_aide|_bras)?:/.test(a.id));
    // Une question de ma famille : un prénom, un métier, la lettre d'un parti. Elle mène à sa page.
    const q = f ? undefined : liste.find((a) => a.maFamille && /^(nommer|metier|parti|invite|fin|age|adieu):/.test(a.id));
    if (q) {
      const cle = `ma-famille/${q.id}`;
      if (this.visiteur?.personneId !== cle) { this.visiteur = { personneId: cle, ou: { x: 0, y: 0 }, texte: q.phrase.replace(/ Réponds dans .*/, '').replace(/ : .*/, '') }; s.version++; }
    } else if (f) {
      if (this.visiteur?.personneId !== f.familleId) { this.visiteur = { personneId: f.familleId!, ou: f.ou!, texte: f.id.startsWith('famille_aide:') ? f.phrase.replace(/ n’ont .*/, ' te demandent de l’aide') : f.id.startsWith('famille_bras:') ? f.phrase.replace(/ ont trop .*/, ' voudraient un de tes ouvriers') : f.phrase.replace(/ : .*/, '') }; s.version++; }
    } else if (v?.personneId !== this.visiteur?.personneId) {
      this.visiteur = v ? { personneId: v.personneId!, ou: v.ou!, texte: v.id === 'marchand' ? 'Le marchand est là' : `${gens(etat).find((g) => g.id === v.personneId)?.nom} cherche du travail` } : null;
      s.version++;
    }
    if (!s.visite || s.panneau || s.message || s.ecriture || s.dictee.enCours) return;
    // Un ordre impossible, ou un trajet quand il est enfermé, se dit déjà par le personnage (`promeneur.ts`).
    const parle = avisJoueur(etat)?.phrase === RAISONS_PROMENADE.enferme;
    // Le nombre de jours change : c'est la cause qui compte. Un travail arrêté, lui, se reconnaît à sa phrase.
    const cle = (a: Alerte): string => (a.id.startsWith('travail:') ? a.phrase : a.id);
    // « Donne à chacun ses travaux » : un bandeau l'a dit à l'ouverture, et « À faire » le garde.
    const a = liste.find((x) => x.id !== 'listes' && (x.niveau !== 'info' || x.id === 'repit' || x.id === 'familles' || x.id.startsWith('famille_') || x.id === 'ressemer' || x.id === 'caravane' || x.id === 'poser_lit' || ['secheresse', 'collet', 'premier_outil', 'tempete', 'tenue', 'lecon', 'roche', 'meteo', 'orage', 'foudre'].includes(x.id) || /^(chasse|blesse|foin|bete|malade|betes_\w+|oeufs|laine|lait|foin_haut):/.test(x.id) || x.id.startsWith('depart:') || (x.id === 'marchand' && !x.personneId)) && x.id !== grave?.id && !this.ecartees.a(x.id) && x.id !== this.offre?.cle && !x.id.startsWith('ordre:') && !(parle && x.id.startsWith('enferme:')) && this.heure - (this.dites.get(cle(x)) ?? -Infinity) > (/saison/.test(x.phrase) ? Infinity : REDIRE));
    if (a) {
      this.dites.set(cle(a), this.heure);
      return s.avis(a.phrase, 'info', true);
    }
  }
}
