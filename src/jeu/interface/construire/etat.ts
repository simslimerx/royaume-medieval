import { type Repaye, memePrix } from '../repayer';
import type { Vec } from '../../../rendu/contrat';
import { couperMur } from '../../../modele';
import { nombreCases } from '../../../modele/masque';
import { longueurTrace } from '../../../modele/trace';
import { COTE_DALLE, type EtatJeu } from '../../contrat';
import { peutDeplacerMaison } from '../lectures';
import type { Travail } from '../outils/pinceau';
import { type Main, enSerie } from '../outils/types';
import type { Choisie } from '../selection';
import type { Session } from '../session';
import { enMain } from '../outils/main';
import { enChaine } from '../outils/tracer';
import { type Changement, type Ouvre, changement } from './changer';
import { enMainDepuisLaReserve } from './enReserve';
import type { Modele } from './modeles';
import { tracerZone } from './zones';
import { SOULEVER, commenceIci, grenierSouleve, mainHaute, menuCommence } from './hauts';
import { RAISON_POTEAUX, poteauxPerdus } from '../../../modele/balustrade';
import { type Case, type IdSection, type Section, ajouterRecent, caseDuModele, outilDe, sectionsDe } from './sections';

/**
 * Où l'on en est dans Construire : la section ouverte, la liste d'une case, ce que l'on est en train de poser, de tracer ou de retoucher.
 * Tout ce qui se fait depuis « Placer », « Peindre » ou « Tracer » est un seul ouvrage : à gauche, en bas, « Effacer le tracé » (ou « Retour ») le défait en entier. Sans DOM.
 */

/** Ce que l'on retouche avec les mêmes gestes que d'habitude, entre « Retour » et le bouton rouge. */
/** `rebatir` : Annuler ou Refaire ont rendu en tracé ce qui était démoli ; il ne reste qu'à toucher « Bâtir », ou à l'effacer. */
export type Retouche = 'deplacer' | 'agrandir' | 'plier' | 'rebatir';
export interface Liste {
  /** Bâtir du neuf. */
  case?: Case;
  /** Changer ce qui est choisi. */
  change?: Changement;
  /** Le modèle à montrer d'abord. */
  vise?: string;
  /** Le dessin que l'on avait choisi ; null : il varie. */
  look?: number | null;
}

/** Un gros tracé : une pièce fermée de plus, ou trois murs, ou vingt mètres de clôture ou de haie, ou vingt mètres carrés de sol. */
const GROS = { murs: 3, metres: 20, carres: 20 } as const;
export function grosTrace(avant: EtatJeu, apres: EtatJeu): boolean {
  const batis = (e: EtatJeu): EtatJeu['maisons'] => [...e.maisons, ...(e.enceintes ?? [])];
  const plus = (mesure: (e: EtatJeu) => number): number => mesure(apres) - mesure(avant);
  return plus((e) => e.maisons.reduce((n, m) => n + (m.salles?.length ?? 0), 0)) > 0
    || plus((e) => batis(e).reduce((n, m) => n + (m.murs?.length ?? 0), 0)) >= GROS.murs
    || plus((e) => e.traces.reduce((n, t) => n + longueurTrace(t.trace, t.ferme), 0)) >= GROS.metres
    || plus((e) => (e.dallages ?? []).reduce((n, d) => n + nombreCases(d.cases), 0)) * COTE_DALLE * COTE_DALLE >= GROS.carres;
}

type Reprise = { main: Main } | { quoi: Retouche; cible: Choisie | null };

export class Construire {
  section: IdSection = 'maison';
  /** La liste ouverte à la place des cases. */
  liste: Liste | null = null;
  /** Le modèle dont on lit le « i », dans la liste. */
  infos: string | null = null;
  retouche: Retouche | null = null;
  /** « Demander Oui » dans le petit menu : un geste sans retour attend sa réponse. */
  question: { titre: string; texte: string; faire(): void; /** Le nom que « Oui » fera perdre, déjà dit dans `texte` (`Nommer.perte`) : on ne le redemande pas. */ perte?: string } | null = null;
  /** La même encore : on y renonce. */
  demander(q: NonNullable<Construire['question']>): void {
    this.question = this.question?.titre === q.titre ? null : q;
    this.s.version++;
  }
  repondre(): void {
    const q = this.question;
    this.question = null;
    if (q) this.s.nommer.accepter(q.perte ?? null, q.faire);
    this.s.version++;
  }
  /** On touche une chose, sans rien tenir ni régler : c'est là que son petit menu se montre. */
  get menuOuvert(): boolean {
    const { s } = this;
    return !s.visite && s.outil !== 'terrain' && !s.main && !s.tiroir && !this.retouche && !s.ecriture && !s.geste && !s.trace.questions.length && !!(s.selection.cible || s.nature || s.solChoisi || s.champChoisi || s.hautChoisi || menuCommence(s));
  }
  /** Entrée, au clavier : le bouton rouge de la liste ouverte. Fourni par le tiroir ; faux s'il n'y a rien à presser. */
  presser: () => boolean = () => false;
  /** Les dernières cases dont on s'est servi. */
  recents: readonly string[] = [];
  /** `recents` a changé : la page le retient. */
  retenir: (l: readonly string[]) => void = () => {};
  /** Le doigt vient de « Mon terrain », de « Champs »… : on y revient en annulant. */
  private depuis: Case | null = null;
  /** Ce que l'on a pris dans une liste : une fois bâti, la même liste revient, sur la même ligne. */
  private pris: { cle: string; look: number | null } | null = null;
  /** Où en était l'historique quand cet ouvrage a commencé ; null : rien en cours. */
  private debut: { pas: number; etat: EtatJeu } | null = null;
  /** Avec quoi l'on trace en ce moment ; et avec quoi avait été fait le tracé retiré, pour que Refaire le rende entre les mêmes mains. */
  private outil: Reprise | null = null;
  private retire: Reprise | null = null;

  constructor(private readonly s: Session) {}

  sections(): Section[] {
    return sectionsDe(this.s.partie.etat, this.recents);
  }
  /** L'état de la partie avant cet ouvrage : ce que l'on a tracé depuis se compte par rapport à lui. */
  get avant(): EtatJeu | null {
    return this.debut?.etat ?? null;
  }
  /** A-t-on déjà posé, tracé ou peint quelque chose ? */
  get entame(): boolean {
    const { partie } = this.s;
    return partie.enBrouillon ? partie.enTrace : !!this.debut && partie.pas > this.debut.pas;
  }

  // ───────────── Le tiroir ─────────────

  /** Montre une section. L'outil du jeu suit : le temps s'arrête dans « Maison », et là seulement. */
  ouvrir(id: IdSection = this.section): void {
    const { s } = this;
    const retire = s.partie.enTrace;
    this.section = this.sections().some((x) => x.id === id) ? id : 'maison';
    this.fermerListe();
    this.finir();
    const o = outilDe(this.section);
    if (s.outil !== o) s.changerOutil(o);
    if (s.main) s.prendre(null);
    s.selection.choisir(null);
    s.nature = null;
    s.solChoisi = s.hautChoisi = null;
    s.champChoisi = null;
    s.maisonEntiere = false;
    s.tiroir = 'construire';
    if (retire) this.direRetire();
    s.version++;
  }
  /** La liste des modèles d'une case. */
  ouvrirCase(c: Case, vise?: string): void {
    if (this.section !== 'recents' || outilDe(this.section) !== outilDe(c.section)) this.ouvrir(this.section === 'recents' ? 'recents' : c.section);
    this.liste = { case: c, ...(vise !== undefined && { vise }) };
    this.infos = null;
    this.s.version++;
  }
  /** La liste où est rangée cette fiche, sur sa ligne ; faux si elle n'est pas offerte. */
  montrer(e: { source: Case['quoi']['genre'] | 'meuble' | 'exterieur' | 'mobilier'; id: string }): boolean {
    const c = caseDuModele(this.s.partie.etat, e as Parameters<typeof caseDuModele>[1]);
    if (!c) return false;
    this.ouvrir(c.section);
    this.ouvrirCase(c, `${e.source}/${e.id}`);
    return true;
  }
  /** Changer une chose bâtie : son petit menu laisse la place à la liste. */
  changer(quoi: Ouvre): void {
    const c = changement(this.s, quoi);
    if (!c) return;
    this.liste = { change: c };
    this.infos = null;
    this.s.tiroir = 'construire';
    this.s.version++;
  }
  private fermerListe(): void {
    this.liste = null;
    this.infos = null;
  }
  /** Du « i » à la liste, de la liste aux cases ou au petit menu. Faux s'il n'y avait plus rien à refermer. */
  reculer(): boolean {
    const { s } = this;
    if (this.infos !== null) this.infos = null;
    else if (this.liste) {
      const { change } = this.liste;
      this.fermerListe();
      if (change) s.tiroir = null;
    } else return false;
    s.version++;
    return true;
  }
  noter(c: Case | null | undefined): void {
    if (!c) return;
    this.recents = ajouterRecent(this.recents, c.id);
    this.retenir(this.recents);
  }

  // ───────────── Placer, peindre, tracer ─────────────

  /** Un ouvrage commence : on retient où l'on en était. */
  commencer(c: Case | null = null): void {
    if (this.effacer()) this.direRetire();
    this.debut = { pas: this.s.partie.pas, etat: this.s.partie.etat };
    this.depuis = c;
    this.pris = null;
    // Ce qui se trace, se peint ou se tire n'entre dans la partie qu'avec « Bâtir ». Ce qui se pose, lui, a son propre aperçu.
    // Le pinceau du terrain aussi : sa zone n'est rien avant son bouton rouge, et ce qu'il achète est payé tout de suite.
    const { main, outil } = this.s;
    if (main ? !enChaine(main) && main.genre !== 'materiau' : outil === 'terrain') return;
    this.s.partie.ouvrirBrouillon();
    this.outil = main ? { main } : { quoi: 'agrandir', cible: this.s.selection.cible };
  }
  /** Le tracé s'en va ; Refaire saura le rendre. */
  private effacer(): boolean {
    const { outil } = this;
    const retire = this.s.partie.effacer();
    // Ce qu'Annuler ou Refaire avaient rendu revient de la pile, sans outil.
    if (outil && !('quoi' in outil && outil.quoi === 'rebatir') && (retire || !this.retire)) this.retire = outil;
    this.outil = null;
    return retire;
  }
  /** Ce qu'il faut pour rebâtir ce qui vient d'être rendu en tracé. */
  aRebatir: Repaye = {};
  /** Annuler ou Refaire vont rendre en tracé ce qui est démoli : rien en main, son prix, et « Bâtir ». */
  rebatir(du: Repaye): void {
    const { s } = this;
    this.aRebatir = du;
    // De l'un à l'autre, la barre reste.
    if (this.retouche === 'rebatir') return;
    if (s.visite || s.outil === 'terrain') s.changerOutil('batir');
    if (s.main) s.prendre(null);
    s.selection.choisir(null);
    this.retoucher('rebatir');
  }
  /** Le prix montré suit la partie : ce qui tenait encore a pu être démoli pendant que le tracé attend. Vrai s'il vient de changer, et c'est dit. */
  suivrePrix(): boolean {
    return this.montrerPrix(this.retouche === 'rebatir' ? this.s.partie.prixDuRendu() : null, this.aRebatir);
  }
  /** Le doigt, la souris ou une touche s'appuie : c'est ce prix-là que l'on a lu. Il peut changer avant que le doigt ne se lève. */
  appuyer(): void {
    this.prixLu = this.retouche === 'rebatir' ? this.aRebatir : null;
  }
  private prixLu: Repaye | null = null;
  /** « Bâtir » : on recompte, et l'on ne prend que le prix qui a été lu. Vrai s'il a changé : rien n'est pris. */
  private prixPerime(): boolean {
    const { prixLu } = this;
    this.prixLu = null;
    return this.montrerPrix(this.retouche === 'rebatir' ? this.s.partie.prixDuRendu(true) : null, prixLu ?? this.aRebatir);
  }
  private montrerPrix(du: Repaye | null, montre: Repaye): boolean {
    if (!du || memePrix(du, montre)) return false;
    this.aRebatir = du;
    this.s.nouvelleAction();
    this.s.avis('Le prix a changé. Touche Bâtir si tu es d’accord.', 'info', true);
    this.s.version++;
    return true;
  }
  /** Annuler ou Refaire mènent à ce qui tient encore : plus rien n'attend « Bâtir ». */
  rebati(): void {
    if (this.retouche !== 'rebatir') return;
    this.finir();
    this.s.ouvrirConstruire(this.section);
  }
  /** Refaire va rendre un tracé jamais bâti : on reprend ce qui l'avait tracé, et « Bâtir » attend de nouveau. */
  reprendre(): void {
    const { s, retire: r } = this;
    if (s.partie.enBrouillon) return;
    if (r && 'quoi' in r && r.cible) {
      if (s.visite || s.outil === 'terrain') s.changerOutil('batir');
      s.main = null;
      s.selection.choisir(r.cible);
      s.selection.revalider(s.partie.etat);
      if (s.selection.cible) return this.retoucher(r.quoi);
    }
    s.placer(r && 'main' in r ? r.main : { genre: 'mur' });
  }
  /** Ce qui vient d'être payé reste : « Retour » ne défait que la suite. */
  garder(): void {
    if (this.debut) this.debut = { pas: this.s.partie.pas, etat: this.s.partie.etat };
  }
  /** Le tracé s'en va sans que l'on ait touché « Effacer le tracé » : on le dit, et comment le ravoir. */
  direRetire(): void {
    this.s.avis(`Ton tracé n’était pas bâti : il est retiré. ${this.s.visite ? 'Rouvre Construire, puis Refaire, pour le ravoir.' : 'Refaire, en haut, le rend.'}`, 'info', true, true);
  }
  /** « Retirer ce tracé ? » attend, pour le tracé tel qu'il était à ce pas de l'historique. */
  private retrait: number | null = null;
  lireRetrait(): { titre: string; texte: string } | null {
    const { partie } = this.s;
    return this.retrait !== null && partie.enTrace && this.retrait === partie.pas ? { titre: 'Retirer ce tracé ?', texte: 'Il n’est pas encore bâti. Refaire, en haut, le rendra.' } : null;
  }
  repondreRetrait(oui: boolean): void {
    this.retrait = null;
    this.s.version++;
    if (oui) this.quitter();
  }
  /** Le retour du téléphone, ou Échap : un petit tracé s'en va tout de suite ; un gros demande d'abord, et le même geste encore y renonce. */
  demanderRetrait(): void {
    const { partie } = this.s;
    if (this.lireRetrait()) return this.repondreRetrait(false);
    if (!partie.enTrace || !grosTrace(partie.monde, partie.etat)) return this.quitter();
    this.retrait = partie.pas;
    this.s.version++;
  }
  /** On quitte l'ouvrage, sans rien demander. */
  quitter(): void {
    const { enTrace } = this.s.partie;
    this.renoncer();
    if (enTrace) this.direRetire();
  }
  /** L'ouvrage est fini, ou l'on part ailleurs : ce qui n'a pas été bâti s'en va. */
  finir(): void {
    if (this.effacer()) this.direRetire();
    this.debut = null;
    this.depuis = null;
    this.pris = null;
    this.retouche = null;
  }
  /** Le bouton rouge d'une liste. `look` : le dessin voulu ; null, il change à chaque pose. */
  prendre(m: Modele, look: number | null): void {
    const { s, liste } = this;
    if (!liste) return;
    if (liste.change) {
      if (!liste.change.faire(m, look)) return;
      if (m.dispo.raison && !s.message) s.avis(m.dispo.raison, 'info', true);
      this.fermerListe();
      // Son petit menu revient : on change souvent plus d'une chose.
      s.tiroir = null;
      return void s.version++;
    }
    const c = liste.case!;
    if (m.garde) {
      this.fermerListe();
      s.placer(enMainDepuisLaReserve(m.garde));
      this.pris = { cle: m.cle, look: null };
      return;
    }
    const q = c.quoi;
    this.fermerListe();
    if (m.dispo.raison) s.avis(m.dispo.raison, 'info', true);
    switch (q.genre) {
      case 'champ':
        if (m.culture) s.prendreChamp(m.culture);
        else s.prendreTerre('pre');
        break;
      case 'mon-terrain': case 'travail':
        s.prendreTerre(m.cle.split('/')[1] as Travail);
        break;
      case 'commun': return tracerZone(s);
      case 'perso': { const id = m.cle.split('/')[1]; return tracerZone(s, 'personnelle', id === 'nouvelle' ? undefined : id); }
      case 'a-prendre': { const id = m.cle.split('/')[1]; return tracerZone(s, m.cle.split('/')[0] as 'louer' | 'vendre', id === 'nouvelle' ? undefined : id); }
      case 'pont':
        s.prendrePont(m.entree!.id);
        break;
      case 'mur':
        s.materiaux = { ...s.materiaux, mur: m.entree!.id };
        s.prendreMur();
        s.ouvrir(null);
        break;
      case 'sol':
        s.prendreSol(m.entree!.id);
        break;
      case 'haut': {
        const main = mainHaute(m, look);
        // Une lucarne se pose sur le toit : on le voit.
        if (main.quoi === 'lucarne') s.niveaux.montrer(null);
        s.placer(main);
        break;
      }
      case 'maison':
        s.placer({ genre: 'plan', plan: m.plan! });
        break;
      default: {
        const e = m.entree!;
        const objet = enMain(e, look ?? undefined);
        if (objet.genre === 'ouverture') s.retenirStyle(e.id);
        s.placer(objet as Main);
      }
    }
    this.pris = { cle: m.cle, look };
  }
  /** La liste d'où vient ce que l'on tenait, sur la même ligne : reprendre le même ne demande qu'un toucher. */
  private rendre(c = this.depuis, pris = this.pris): void {
    const { s } = this;
    const { message } = s;
    s.arreterGeste();
    s.placement?.oublier();
    this.ouvrir(this.section === 'recents' ? 'recents' : (c?.section ?? this.section));
    if (c) this.liste = { case: c, ...(pris && { vise: pris.cle, look: pris.look }) };
    s.message ??= message;
    s.version++;
  }
  /** On renonce à la copie : ce que l'on copiait est de nouveau choisi. */
  private rendreCopie(de: Choisie): void {
    const { s } = this;
    s.arreterGeste();
    s.placement?.oublier();
    s.prendre(null);
    this.finir();
    s.selection.choisir(de);
    s.selection.revalider(s.partie.etat);
    s.version++;
  }
  /** Ce qui attend la fin du texte d'une pancarte que l'on vient de poser. */
  apresTexte: (() => void) | null = null;
  /** Le texte est fini, gardé ou non. */
  texteFini(): void {
    const suite = this.apresTexte;
    this.apresTexte = null;
    suite?.();
  }
  /** « Bâtir » : la première est commandée. Ce qui se pose en série reste en main, et chaque toucher en pose une autre ; « Terminer » clôt le tout. */
  poser(batir: () => boolean): void {
    this.s.nommer.avec(() => this.commander(batir));
  }
  private commander(batir: () => boolean): void {
    const { s, depuis, pris } = this;
    const copie = s.main?.genre === 'copie';
    if (!batir()) return;
    this.noter(depuis);
    if (s.main) {
      s.placement = null;
      return void s.version++;
    }
    // L'escalier mène à un niveau vide, où l'écran vient de monter : c'est là-haut que l'on continue.
    if (pris?.cle.startsWith('haut/') && commenceIci(s)) return this.finir();
    // La copie est là, choisie : son petit menu suit.
    if (copie) return this.finir();
    // Une pancarte s'écrit tout de suite ; sa liste revient quand le texte est fini.
    if (s.ecriture || s.nommer.question) {
      this.finir();
      this.apresTexte = () => this.rendre(depuis, pris);
      return;
    }
    this.rendre(depuis, pris);
  }
  /** À gauche, en bas : tout l'ouvrage se défait, et l'on revient d'où l'on vient. */
  renoncer(): void {
    const { s, debut, depuis, pris, retouche } = this;
    // « Touche Bâtir pour le remettre » : il n'y a plus rien à bâtir. Un refus, lui, reste à lire.
    if (retouche === 'rebatir' && s.message?.ton === 'info') s.message = null;
    // La pancarte d'un lieu, prise en Agir : on y revient.
    if (s.nommer.renoncer()) return;
    if (s.placement) return s.placement.main.genre === 'copie' ? this.rendreCopie(s.placement.main.de) : this.rendre();
    const cible = retouche ? this.retouchee : null;
    s.arreterGeste();
    s.trace.recommencer(null);
    const { enBrouillon } = s.partie;
    this.effacer();
    if (!enBrouillon && debut) s.partie.revenirA(debut.pas);
    this.finir();
    if (cible) {
      s.main = null;
      s.maisonEntiere = false;
      s.selection.choisir(cible);
      s.selection.revalider(s.partie.etat);
      if (s.selection.cible) return void s.version++;
    }
    if (pris) return this.rendre(depuis, pris);
    s.ouvrirConstruire(depuis?.section ?? this.section);
  }
  /** Le bouton rouge d'un tracé ou d'une retouche : ce qui est fait reste, et le tiroir revient. */
  terminer(): void {
    const { s, depuis } = this;
    s.arreterGeste();
    // Une seule question à la fois : « Retirer ce tracé ? » n'a plus cours.
    this.retrait = null;
    // On ne prend jamais que le prix que l'on a montré.
    if (this.prixPerime()) return;
    // Des poteaux seuls, là-haut, ne portent rien : on cherchait sans doute la balustrade.
    const n = s.partie.niveau;
    const avant = s.partie.monde.maisons;
    if (n && s.partie.reel.maisons.some((h) => poteauxPerdus(h, n) && !avant.some((x) => x.id === h.id && poteauxPerdus(x, n)))) { s.avis(RAISON_POTEAUX, 'limite', true); return s.vibrer(22); }
    if (s.nommer.perdraitTrace(() => this.terminer())) return;
    // L'étage que l'on ferme soulève le grenier : on le dit, et l'on attend « Oui ».
    if (!this.souleve && grenierSouleve(s)) return s.nommer.confirmer(SOULEVER.titre, SOULEVER.texte, () => { this.souleve = true; try { this.terminer(); } finally { this.souleve = false; } });
    if (this.entame) this.noter(depuis);
    // « Touche Bâtir », « Tracé de 6 m »… : c'est fait.
    if (s.partie.enTrace) s.nouvelleAction();
    s.partie.confirmer();
    // L'étage que l'on commence n'est pas fermé : son petit menu revient, avec ce qu'il reste à faire.
    if (commenceIci(s)) { this.finir(); s.prendre(null); s.tiroir = null; return void s.version++; }
    if (enSerie(s.main) || this.pris) return this.rendre();
    // « Trop tard pour semer », « C'est noté » : la phrase de ce que l'on vient de faire reste à lire.
    const { message } = s;
    this.finir();
    s.ouvrirConstruire(depuis?.section ?? this.section);
    s.message ??= message;
  }
  /** « Oui », le grenier peut monter. */
  private souleve = false;
  get caseEnCours(): Case | null {
    return this.depuis;
  }

  // ───────────── Retoucher ce qui est bâti ─────────────

  private retouchee: Choisie | null = null;
  /** La chose se tire, s'agrandit ou se plie avec les gestes du jeu ; « Retour » la remet comme avant. */
  retoucher(quoi: Retouche): void {
    const { s } = this;
    this.commencer();
    this.retouchee = s.selection.cible;
    this.retouche = quoi;
    this.outil = { quoi, cible: this.retouchee };
    s.tiroir = null;
    if (quoi === 'deplacer') s.maisonEntiere = !!s.selection.cible && 'maisonId' in s.selection.cible && s.selection.cible.genre !== 'ouverture';
    s.version++;
  }
  /** La copie se montre à côté, comme tout ce que l'on tient : rien n'est commandé avant « Bâtir ». `ou` : la place libre la plus proche. */
  copier(de: Choisie, ou: Vec): void {
    const { s } = this;
    s.placer({ genre: 'copie', de });
    s.placement!.viser(ou);
    s.version++;
  }
  /** Un coin de plus dans le mur choisi, prêt à être tiré. */
  plier(ou: Vec): void {
    const { s } = this;
    const p = s.selection.partie;
    if (p?.genre !== 'pan') return;
    const origine = s.selection.cible;
    this.commencer();
    const r = couperMur(s.partie.etat, p.maisonId, p.murId, ou);
    if (!s.appliquer(r, false) || !r.ok || !r.arrivee) return this.finir();
    s.selection.choisir({ genre: 'coin', maisonId: r.maisonId ?? p.maisonId, coinId: r.arrivee.coinId });
    this.retouche = 'plier';
    this.outil = { quoi: 'plier', cible: origine };
    this.retouchee = origine;
    s.version++;
  }
  /** Ce qui se tire en ce moment peut-il aussi tourner ? */
  get tournable(): boolean {
    const c = this.s.selection.cible;
    return !!c && (!('maisonId' in c) || peutDeplacerMaison(this.s.partie.etat, c.maisonId).possible);
  }
}
