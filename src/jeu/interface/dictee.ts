import type { Vec } from '../../rendu/contrat';
import { casesDuPinceau } from '../../modele';
import { type CasePeinte, type Consigne, ID_JOUEUR, aFaireDans, casesPeintes, gens, zonePeinte } from './lectures';
import type { Marque, ZonePeinte } from '../contrat';
import type { GesteOutil } from './outils/types';
import type { Session } from './session';

/**
 * Dire sur la carte ce qu'on veut de ses gens. Deux façons : peindre au doigt où un travail se fait, pour un ordre permanent ou un
 * avis ; ou montrer à quelqu'un ce qu'il doit faire, en touchant un arbre, un chantier, le sol. Un petit panneau (`ordres.ts`) guide le joueur.
 */

export type Zone = NonNullable<Consigne['zone']>;
type EnCours =
  | { genre: 'zone'; travaux: Consigne['travaux']; zone: Zone | null; rendre(z: Zone | null): void }
  | { genre: 'montrer'; personneId: string };

/** Rayon du pinceau (m) : assez gros pour un doigt, assez fin pour contourner une maison. */
const PINCEAU = 2;
/** Compter ce qu'il y a à faire se refait au plus à ce rythme pendant le geste (ms). */
const COMPTER = 90;
/** Ce qu'on voit autour de la zone, ou de son personnage, en commençant (m). */
const AUTOUR = 32;

export class Dictee {
  enCours: EnCours | null = null;
  /** Le doigt efface au lieu de peindre. */
  gomme = false;
  private peintes = new Map<string, CasePeinte>();
  private montree: ZonePeinte = { sens: 'ajout', acceptees: [], refusees: [] };
  private combien = 0;
  private compte = 0;

  constructor(private readonly s: Session) {}

  /** `depuis` : la zone déjà peinte ; un rond d'avant se remplit d'abord de cases. `rendre` reçoit le nouveau, ou null si le joueur renonce. */
  choisirZone(travaux: Consigne['travaux'], depuis: Zone | undefined, rendre: (z: Zone | null) => void): void {
    this.commencer({ genre: 'zone', travaux, zone: depuis ?? null, rendre });
    this.gomme = false;
    this.repeindre(!depuis ? [] : depuis.cases ? casesPeintes(depuis) : casesDuPinceau(this.s.partie.etat, [depuis], depuis.rayon));
    const o = depuis ?? this.s.promeneur.ou();
    const r = Math.max(AUTOUR, (depuis?.rayon ?? 0) * 1.15);
    if (o) this.s.camera.recadrer({ x0: o.x - r, y0: o.y - r, x1: o.x + r, y1: o.y + r }, { marge: 0 });
    this.compter(true);
  }
  montrer(personneId: string): void {
    this.commencer({ genre: 'montrer', personneId });
  }
  private commencer(e: EnCours): void {
    const { s } = this;
    if (s.outil !== 'agir') s.changerOutil('agir');
    s.nouvelleAction();
    s.ouvrir(null);
    this.enCours = e;
  }
  /** À qui parle-t-on ? null : à son propre personnage. */
  get qui(): string | null {
    return this.enCours?.genre === 'montrer' ? this.enCours.personneId : null;
  }
  get zone(): boolean {
    return this.enCours?.genre === 'zone';
  }

  private repeindre(cases: readonly CasePeinte[]): void {
    this.peintes = new Map(cases.map((c) => [`${c.x},${c.y}`, c]));
    this.montree = { sens: 'ajout', acceptees: [...this.peintes.values()], refusees: [] };
  }
  /** Passe le pinceau ou la gomme de `a` à `b` (m). */
  private passer(a: Vec, b: Vec, fini: boolean): void {
    const e = this.enCours;
    if (e?.genre !== 'zone') return;
    for (const c of casesDuPinceau(this.s.partie.etat, [a, b], PINCEAU)) if (this.gomme) this.peintes.delete(`${c.x},${c.y}`); else this.peintes.set(`${c.x},${c.y}`, c);
    this.repeindre([...this.peintes.values()]);
    e.zone = zonePeinte(this.montree.acceptees);
    this.compter(fini);
    this.s.version++;
  }
  /** Les cases à peindre par-dessus la carte ; null : on ne choisit pas de zone. */
  get cases(): ZonePeinte | null {
    return this.zone ? this.montree : null;
  }
  /** Tout effacer, et recommencer. */
  vider(): void {
    if (this.enCours?.genre !== 'zone') return;
    this.repeindre([]);
    this.enCours.zone = null;
    this.gomme = false;
    this.compter(true);
    this.s.version++;
  }
  changerGomme(oui: boolean): void {
    this.gomme = oui;
    this.s.version++;
  }
  private compter(fini: boolean): void {
    const e = this.enCours;
    const t = performance.now();
    if (e?.genre !== 'zone' || (!fini && t - this.compte < COMPTER)) return;
    this.compte = t;
    this.combien = e.zone ? aFaireDans(this.s.partie.etat, { travaux: e.travaux, zone: e.zone }) : 0;
  }
  toucher(ecran: Vec): void {
    const c = this.s.camera.versMonde(ecran);
    this.passer(c, c, true);
  }
  /** Le doigt peint en glissant. */
  geste(depart: Vec): GesteOutil | null {
    const e = this.enCours;
    if (e?.genre !== 'zone') return null;
    const [avant, cases] = [e.zone, [...this.peintes.values()]];
    let ici = this.s.camera.versMonde(depart);
    this.passer(ici, ici, false);
    return {
      auDeuxieme: 'annuler',
      defile: false,
      bouger: (doigt) => { const la = this.s.camera.versMonde(doigt); this.passer(ici, la, false); ici = la; },
      finir: () => { this.compter(true); this.s.version++; },
      annuler: () => {
        e.zone = avant;
        this.repeindre(cases);
        this.compter(true);
        this.s.version++;
      },
    };
  }

  /** Ce que dit le petit panneau. */
  phrase(): string {
    const e = this.enCours;
    if (!e) return '';
    if (e.genre === 'montrer') {
      const g = gens(this.s.partie.etat).find((x) => x.id === e.personneId);
      return g ? `Montre à ${g.nom} ce qu’il doit faire : tiens le doigt sur un arbre, un chantier ou un champ, ou touche le sol pour l’y envoyer.${g.enAttente ? ' Il est trop loin : il n’a pas encore entendu tes ordres.' : ''}` : '';
    }
    if (!e.zone) return this.peintes.size ? 'C’est trop grand pour une seule zone : efface un peu.' : 'Peins avec le doigt où ce travail se fait. Deux doigts bougent la carte.';
    const n = this.combien;
    return `${this.peintes.size}\u00a0m² peints. ${n ? `${n} chose${n > 1 ? 's' : ''} à y faire.` : 'Rien à y faire pour le moment.'}`;
  }
  /** Des ordres attendent que la personne les entende. */
  get attend(): boolean {
    return !!this.qui && !!gens(this.s.partie.etat).find((g) => g.id === this.qui)?.enAttente;
  }
  valider(): void {
    const e = this.enCours;
    this.enCours = null;
    this.s.version++;
    if (e?.genre === 'zone') e.rendre(e.zone);
  }
  /** Renonce ; faux s'il n'y avait rien en cours. */
  quitter(): boolean {
    const e = this.enCours;
    if (!e) return false;
    this.enCours = null;
    this.s.version++;
    if (e.genre === 'zone') e.rendre(null);
    return true;
  }
  /** Le joueur est passé à autre chose : rien ne se rouvre. */
  oublier(): void {
    this.enCours = null;
  }
  /** Celui à qui l'on parle s'en va, ou n'est plus à son service. */
  suivre(): void {
    if (this.qui && gens(this.s.partie.etat).find((g) => g.id === this.qui)?.statut !== 'solde') {
      this.enCours = null;
      this.s.version++;
    }
  }

  marques(): Marque[] {
    const e = this.enCours;
    if (e?.genre === 'zone') return [];
    const g = this.qui && this.qui !== ID_JOUEUR && gens(this.s.partie.etat).find((x) => x.id === this.qui);
    return g ? [{ style: 'selection', ferme: true, points: Array.from({ length: 24 }, (_, i) => ({ x: g.x + Math.cos((i * Math.PI) / 12) * 0.7, y: g.y + Math.sin((i * Math.PI) / 12) * 0.7 })) }] : [];
  }
}
