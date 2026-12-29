import type { Vec } from '../../rendu/contrat';
import { type ResultatTache, type VuePromis, demanderEnMariage, gens, lirePromis, offrirA, questionsLignee, sePromener } from './lectures';
import type { Session } from './session';

/**
 * Ma famille, sur la carte : la petite carte d'une rencontre (se promener, offrir, demander), et le temps qui repasse à ×1 quand une question attend.
 * Aucune règle ici : tout vient de la simulation. Sans élément de page.
 */
export class MaFamille {
  /** La personne dont la petite carte est ouverte. */
  carte: string | null = null;
  /** Questions pour lesquelles on a déjà ralenti le temps, dans cette partie. */
  private vues: Set<string> | null = null;
  private attente = 0;

  constructor(private readonly s: Session) {}
  private get etat() { return this.s.partie.etat; }
  lire(): VuePromis | null { return this.carte === null ? null : lirePromis(this.etat, this.carte); }
  ouvrir(id: string): void {
    if (!lirePromis(this.etat, id)) return this.s.avis('Cette personne n’est plus libre.', 'limite');
    this.s.familles.fermer();
    this.s.tiroir = null;
    this.s.roulette.fermer();
    this.carte = id;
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
  demander(): void {
    const v = this.lire();
    if (!v) return;
    const dire = v.demander.risque ? 'Vous vous connaissez encore peu : la réponse peut être non, et il faudra attendre douze jours.' : 'Vous vous plaisez beaucoup.';
    this.s.confirmer(`Demander ${v.nom} en mariage ?`, dire, 'Demander', () => { if (this.faire(demanderEnMariage)) this.fermer(); });
  }
  avancer(dt: number): void {
    if ((this.attente -= dt) > 0) return;
    this.attente = 0.8;
    if (!this.etat.carte || !this.etat.simulation) return;
    if (this.carte !== null && !this.lire()) this.fermer();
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
