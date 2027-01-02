import type { QuestionCarte } from './questionCarte';
import { bijouADemander, questionBijou } from './rangeeBijoux';
import { type IdBijou, type VueBijou, lireBijoux } from './lectures';
import { COUR } from '../../simulation/donnees/lignee';
import type { Vec } from '../../rendu/contrat';
import { type ResultatTache, type VuePromis, ID_JOUEUR, demanderEnMariage, gens, lireAncien as lirePasse, lirePromis, offrirA, questionsLignee, sePromener } from './lectures';
import type { Session } from './session';

/** Après un non. En lettres, comme partout où le jeu le dit. */
const ATTENTE = COUR.refus === 12 ? 'douze' : String(COUR.refus);

/**
 * Ma famille, sur la carte : la petite carte d'une rencontre (se promener, offrir, demander), et le temps qui repasse à ×1 quand une question attend.
 * Aucune règle ici : tout vient de la simulation. Sans élément de page.
 */
export class MaFamille {
  /** La personne dont la petite carte est ouverte. */
  carte: string | null = null;
  /** « Demander en mariage ? », ou « Offrir ce bijou ? », se pose dans la carte. */
  private question: 'mariage' | IdBijou | null = null;
  /** Questions pour lesquelles on a déjà ralenti le temps, dans cette partie. */
  private vues: Set<string> | null = null;
  private attente = 0;
  /** Le dernier passage de main déjà annoncé. */
  private passage: number | undefined;

  constructor(private readonly s: Session) {}
  private get etat() { return this.s.partie.etat; }
  lire(): VuePromis | null { return this.carte === null ? null : lirePromis(this.etat, this.carte); }
  ouvrir(id: string): void {
    if (!lirePromis(this.etat, id)) return this.s.avis('Cette personne n’est plus libre.', 'limite');
    this.s.familles.fermer();
    this.s.tiroir = null;
    this.s.fileOuverte = false;
    this.s.roulette.fermer();
    this.carte = id;
    this.question = null;
    this.s.version++;
  }
  fermer(): void {
    if (this.carte === null) return;
    this.carte = null;
    this.s.version++;
  }
  /** L'invité venu par lettre, sous ce doigt : sa carte s'ouvre. Les autres ont leur fiche ou celle de leur famille. */
  sous(p: Vec): string | null {
    const i = this.etat.simulation?.lignee?.invite;
    const g = i?.etape === 'la' ? gens(this.etat).find((x) => x.id === i.membre.id && x.lieu !== 'dedans') : undefined;
    return g && Math.hypot(g.x - p.x, g.y - p.y) < Math.max(0.7, this.s.camera.metres(20)) ? g.id : null;
  }
  private faire(commande: (etat: Session['partie']['etat'], id: string) => ResultatTache): boolean {
    if (this.carte === null) return false;
    this.s.nouvelleAction();
    const fait = this.s.recolte.appliquer(commande(this.etat, this.carte));
    if (fait) this.s.vibrer(12);
    return fait;
  }
  promener(): void { if (this.faire(sePromener)) this.fermer(); }
  offrir(): void { this.faire(offrirA); }
  /** Les bijoux que l'on peut lui offrir maintenant : en réserve, ni portés ni en gage ; aucun tant que le dernier cadeau est frais. */
  bijoux(): readonly VueBijou[] {
    const l = this.carte === null ? [] : lireBijoux(this.etat).filter((b) => b.libres > 0);
    return l.length && offrirA(this.etat, this.carte!, l[0]!.ressource).ok ? l : [];
  }
  /** Offrir celui-là ; dès cent pièces, une question d'abord. */
  offrirBijou(b: VueBijou): void {
    if (bijouADemander(b)) this.question = b.ressource;
    else this.faire((e, id) => offrirA(e, id, b.ressource));
  }
  demander(): void { this.question = this.question === 'mariage' ? null : 'mariage'; }
  /** « Pas encore ». */
  renoncer(): void { this.question = null; }
  /** « Oui ». */
  repondre(): void {
    const { question } = this;
    if (!this.lireQuestion()) return;
    this.question = null;
    if (question === 'mariage') { if (this.faire(demanderEnMariage)) this.fermer(); } else if (question) this.faire((e, id) => offrirA(e, id, question));
  }
  lireQuestion(): QuestionCarte | null {
    if (this.question && this.question !== 'mariage') {
      const b = this.bijoux().find((x) => x.ressource === this.question);
      return b ? questionBijou(b) : null;
    }
    const v = this.question ? this.lire() : null;
    if (!v?.demander.possible) return null;
    const texte = v.demander.risque ? `Un non : ${ATTENTE} jours d’attente` : 'Vous vous plaisez beaucoup';
    return { titre: `Demander ${v.nom.split(' ')[0]} en mariage ?`, texte, non: 'Pas encore', oui: 'Demander', ...(v.demander.risque && { dit: `Vous vous connaissez encore peu : la réponse peut être non, et il faudra attendre ${ATTENTE} jours.` }) };
  }
  /** La main est passée : le temps s'arrête, on l'explique, et la carte va au nouveau personnage. */
  private prendreLaSuite(p: { de: string; nom: string; vers: string; deces?: true }): void {
    const { s } = this;
    const v = this.etat.horloge.vitesse;
    s.partie.reglerVitesse(0);
    const texte = p.deces ? `Cette nuit, ${p.nom} s’est éteint${lirePasse(this.etat, p.de)?.sexe === 'femme' ? 'e' : ''} paisiblement, dans son lit. ${p.vers} prend la suite : la maison, les terres, les pièces, le rang et les gens sont à toi, comme avant.` : `${p.nom} te confie la maison, et son foulard rouge. Tout ce que vous avez bâti reste : terres, pièces, rang et gens. L’ancien vit toujours ici, et aide un peu.`;
    s.annoncer(`Te voilà ${p.vers}`, texte, `Continuer avec ${p.vers}`, () => {
      const g = gens(this.etat).find((x) => x.id === ID_JOUEUR);
      if (g) s.camera.approcher({ x0: g.x - 5, y0: g.y - 5, x1: g.x + 5, y1: g.y + 5 }, 24);
      s.partie.reglerVitesse(p.deces ? 1 : v === 5 ? 1 : v);
    });
  }
  avancer(dt: number): void {
    if ((this.attente -= dt) > 0) return;
    this.attente = 0.8;
    if (!this.etat.carte || !this.etat.simulation) return;
    if (this.carte !== null && !this.lire()) this.fermer();
    const p = this.etat.simulation.lignee?.passage;
    if (this.passage === undefined) this.passage = p?.pas ?? -1;
    else if (p && p.pas !== this.passage) {
      this.passage = p.pas;
      this.prendreLaSuite(p);
    }
    if (this.etat.horloge.vitesse === 0) return;
    const l = questionsLignee(this.etat);
    // En ouvrant la partie, ce qui attendait déjà n'arrête rien.
    if (!this.vues) return void (this.vues = new Set(l));
    for (const id of l) if (!this.vues.has(id)) {
      this.vues.add(id);
      if (this.etat.horloge.vitesse === 5) this.s.partie.reglerVitesse(1);
    }
  }
}
