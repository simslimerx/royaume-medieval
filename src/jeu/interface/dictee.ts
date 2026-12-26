import type { Vec } from '../../rendu/contrat';
import { type Consigne, ID_JOUEUR, aFaireDans, gens, zoneAuDoigt } from './lectures';
import type { Marque } from '../contrat';
import type { GesteOutil } from './outils/types';
import type { Session } from './session';

/**
 * Dire sur la carte ce qu'on veut de ses gens. Deux façons : choisir un coin au doigt, du milieu vers le bord, pour un ordre permanent ou un
 * avis ; ou montrer à quelqu'un ce qu'il doit faire, en touchant un arbre, un chantier, le sol. Un petit panneau (`ordres.ts`) guide le joueur.
 */

export type Zone = NonNullable<Consigne['zone']>;
type EnCours =
  | { genre: 'zone'; travaux: Consigne['travaux']; zone: Zone | null; rendre(z: Zone | null): void }
  | { genre: 'montrer'; personneId: string };

/** Rayon d'un coin seulement touché (m). */
const RAYON = 20;
/** Compter ce qu'il y a à faire se refait au plus à ce rythme pendant le geste (ms). */
const COMPTER = 90;
/** Ce qu'on voit autour du coin, ou de son personnage, en commençant (m). */
const AUTOUR = 32;

export class Dictee {
  enCours: EnCours | null = null;
  private combien = 0;
  private compte = 0;

  constructor(private readonly s: Session) {}

  /** `depuis` : le coin déjà choisi. `rendre` reçoit le nouveau, ou null si le joueur renonce. */
  choisirZone(travaux: Consigne['travaux'], depuis: Zone | undefined, rendre: (z: Zone | null) => void): void {
    this.commencer({ genre: 'zone', travaux, zone: depuis ?? null, rendre });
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

  private placer(z: Zone, fini: boolean): void {
    if (this.enCours?.genre !== 'zone') return;
    this.enCours.zone = z;
    this.compter(fini);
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
    if (this.enCours?.genre === 'zone') this.placer({ x: c.x, y: c.y, rayon: this.enCours.zone?.rayon ?? RAYON }, true);
  }
  /** Le doigt part du milieu et s'arrête au bord. */
  geste(depart: Vec): GesteOutil | null {
    const e = this.enCours;
    if (e?.genre !== 'zone') return null;
    const avant = e.zone;
    const c = this.s.camera.versMonde(depart);
    return {
      auDeuxieme: 'annuler',
      defile: false,
      bouger: (doigt) => this.placer(zoneAuDoigt(c, this.s.camera.versMonde(doigt)), false),
      finir: () => e.zone && this.placer(e.zone, true),
      annuler: () => {
        e.zone = avant;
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
    if (!e.zone) return 'Pose le doigt au milieu du coin, puis éloigne-le jusqu’au bord.';
    const n = this.combien;
    return `${Math.round(e.zone.rayon)} mètres à la ronde. ${n ? `${n} chose${n > 1 ? 's' : ''} à y faire.` : 'Rien à y faire pour le moment.'}`;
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
    if (e?.genre === 'zone') {
      const z = e.zone;
      if (!z) return [];
      return [{ style: 'fantome', ferme: true, points: Array.from({ length: 64 }, (_, i) => ({ x: z.x + Math.cos((i * Math.PI) / 32) * z.rayon, y: z.y + Math.sin((i * Math.PI) / 32) * z.rayon })) }, { style: 'poigneeActive', points: [{ x: z.x, y: z.y }] }];
    }
    const g = this.qui && this.qui !== ID_JOUEUR && gens(this.s.partie.etat).find((x) => x.id === this.qui);
    return g ? [{ style: 'selection', ferme: true, points: Array.from({ length: 24 }, (_, i) => ({ x: g.x + Math.cos((i * Math.PI) / 12) * 0.7, y: g.y + Math.sin((i * Math.PI) / 12) * 0.7 })) }] : [];
  }
}
