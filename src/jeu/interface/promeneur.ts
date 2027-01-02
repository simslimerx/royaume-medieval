import type { Vec } from '../../rendu/contrat';
import { ID_JOUEUR, allerA, arreterJoueur, avisJoueur, destination, gens, voyageDuJoueur } from './lectures';
import type { EtatJeu } from '../contrat';
import { aSesDebuts } from './recolte';
import type { Session } from './session';

/**
 * Le personnage du joueur, vu de l'interface : on touche le sol en Agir, il s'y rend, sauf s'il fait ce qu'on lui a demandé : il faut alors tenir le doigt. Rien ici n'est une action à annuler. Dans
 * l'Atelier il n'y a personne, et tout ce qui suit reste muet.
 */

/** Écart entre deux coups d'œil à ce qu'il a à dire, et à sa place sur l'écran (s). */
const AVIS = 1;
const REGARD = 0.25;
/** À « Moi », on s'approche au moins jusque-là (px par mètre). */
const ECHELLE_MOI = 26;
/** Le conseil de départ attend que le joueur ait regardé un peu (s). */
const CONSEIL = { regarder: 3, agir: 0.5 };
/** Ce qu'il découvre en marchant s'enregistre au plus aussi souvent (s). */
const ENREGISTRER = 4;

/** Les travaux que le joueur a désignés ou tracés : une récolte, un chantier et ce qu'on lui apporte, un champ et ses graines, un terrassement ou une galerie, une commande à la forge. */
const DEMANDES = /^(?:[tcapsej]:|d:etage\/)/;
const joueur = (etat: EtatJeu) => etat.simulation?.personnes.find((p) => p.id === ID_JOUEUR);

export class Promeneur {
  /** Hors de l'écran, ou caché sous un toit fermé : un bouton propose de le retrouver. */
  horsDeVue = false;
  /** Un conseil par mode, demandé quand rien d'autre ne se passe ; null s'il a déjà été lu. */
  readonly conseils: Record<'regarder' | 'agir', (() => string | null) | null> = { regarder: null, agir: null };
  /** Ses « Débuts » viennent de finir : ce qui change pour le toucher, une seule fois ; null s'il l'a déjà lu. */
  conseilFin: (() => string | null) | null = null;
  private debute = false;
  private vise: Vec | null = null;
  private entendu: string | null;
  private enMarche = false;
  private avis = AVIS;
  private regard = 0;
  private repos = 0;
  private brume: unknown;
  private aEnregistrer = false;
  private depuis = 0;

  constructor(private readonly s: Session) {
    const { etat } = s.partie;
    // Ce qu'il disait en fermant le pays, le joueur l'a déjà lu.
    this.entendu = avisJoueur(etat)?.cle ?? null;
    this.enMarche = !!this.but();
    this.brume = etat.carte?.decouvert;
    this.debute = aSesDebuts(etat);
  }

  get present(): boolean {
    return !!joueur(this.s.partie.etat);
  }
  /** Où il va, ou l'endroit touché tant qu'il cherche son chemin ; null à l'arrêt. */
  but(): Vec | null {
    const { etat } = this.s.partie;
    return destination(etat) ?? (joueur(etat)?.cherche !== undefined ? this.vise : null);
  }
  /** Le même endroit, pour la marque au sol : seulement s'il y va parce qu'on l'a touché, pas quand il va au travail. Elle reste pendant qu'il mange ou dort en chemin. */
  repere(): Vec | null {
    const p = joueur(this.s.partie.etat);
    if (p?.voyage) return p.voyage.etage === undefined ? p.voyage : null;
    return joueur(this.s.partie.etat)?.activite.genre === 'se_deplacer' ? this.but() : null;
  }
  /** Là où on le voit. */
  ou(): Vec | null {
    const g = gens(this.s.partie.etat).find((x) => x.id === ID_JOUEUR);
    return g ? { x: g.x, y: g.y } : null;
  }

  /** Il fait ce que le joueur lui a demandé : il a des ordres, ou en main un travail désigné. Alors un simple toucher du sol ne l'en détourne plus. Ce qu'il fait de lui-même (garnir le feu, ranger, manger…) n'en est pas.
   * Pendant les « Débuts », seul un ordre direct le retient : un débutant trace un champ, puis touche le sol une fois sur deux en plein ouvrage. Il reprend de lui-même. */
  get occupe(): boolean {
    const { etat } = this.s.partie;
    const p = joueur(etat);
    // Un état abîmé peut n'avoir ni l'un ni l'autre : l'écran tient debout quand même.
    return !!p?.ordres?.length || (DEMANDES.test(p?.activite?.cle ?? '') && !aSesDebuts(etat));
  }
  /** Un simple toucher du sol. Occupé, il continue, et l'on dit le geste qui l'envoie. */
  toucher(p: Vec, etage?: number): (() => void) | null {
    if (!this.occupe) return this.aller(p, etage);
    this.s.avis('Il fait ce que tu lui as demandé. Pour l’envoyer ici, tiens le doigt sur le sol.', 'info', true);
    return null;
  }
  /** L'envoie à cet endroit. Rend de quoi l'oublier : le début d'un double toucher n'était pas un ordre. */
  aller(p: Vec, etage?: number): (() => void) | null {
    const { s } = this;
    const avant: (Vec & { etage?: number }) | null = joueur(s.partie.etat)?.voyage ?? this.but();
    const r = allerA(s.partie.etat, p, etage);
    if (!r.ok) {
      s.avis(r.raison, 'limite', true);
      return null;
    }
    this.vise = p;
    this.conseils.agir = null;
    s.partie.vivre(r.etat);
    if (r.avis) s.avis(r.avis, 'info', true);
    return () => {
      const { etat } = s.partie;
      const x = avant ? allerA(etat, avant, avant.etage) : arreterJoueur(etat);
      if (x.ok) s.partie.vivre(x.etat);
      s.nouvelleAction();
    };
  }

  /** La maison dont le toit fermé le cache, ou null. */
  private toitDessus(): string | null {
    const g = gens(this.s.partie.etat).find((x) => x.id === ID_JOUEUR);
    return g?.lieu === 'dedans' && g.maisonId && !this.s.toitsOuverts().includes(g.maisonId) ? g.maisonId : null;
  }

  /** Amène la vue sur lui, assez près pour le voir ; un toit qui le cache s'ouvre, comme si on l'avait touché. */
  retrouver(): void {
    const p = this.ou();
    if (!p) return;
    const toit = this.s.visite ? this.toitDessus() : null;
    if (toit) this.s.basculerToitDe(toit);
    this.s.camera.approcher({ x0: p.x - 2, y0: p.y - 2, x1: p.x + 2, y1: p.y + 2 }, ECHELLE_MOI);
    this.horsDeVue = false;
    this.s.version++;
  }

  /** À chaque image. */
  suivre(dt: number): void {
    const { s } = this;
    if (!this.present) return;
    const marche = !!this.but();
    const decouvert = s.partie.etat.carte?.decouvert;
    if (decouvert !== this.brume) [this.brume, this.aEnregistrer] = [decouvert, true];
    this.depuis += dt;
    // Arrivé, ou de temps en temps quand il découvre : cela s'enregistre, sans attendre que la page se ferme.
    if ((this.enMarche && !marche) || (this.aEnregistrer && this.depuis >= ENREGISTRER)) {
      s.partie.sauver();
      [this.aEnregistrer, this.depuis] = [false, 0];
    }
    this.enMarche = marche;
    if ((this.avis -= dt) <= 0) {
      this.avis = AVIS;
      this.ecouter();
      this.finirDebuts();
    }
    this.repos = s.visite && !s.message && !s.tiroir ? this.repos + dt : 0;
    const mode = s.outil === 'agir' ? 'agir' : 'regarder';
    const conseil = this.repos > CONSEIL[mode] && this.conseils[mode]?.();
    if (conseil) s.avis(conseil, 'info', true);
    if (this.repos > CONSEIL[mode]) this.conseils[mode] = null;
    if ((this.regard -= dt) > 0) return;
    this.regard = REGARD;
    const p = this.ou();
    const q = p && s.camera.versEcran(p);
    const z = s.camera.zone;
    const loin = !!q && (q.x < z.x0 || q.y < z.y0 || q.x > z.x1 || q.y > z.y1 || !!this.toitDessus());
    if (loin === this.horsDeVue) return;
    this.horsDeVue = loin;
    s.version++;
  }
  /** Le dernier premier pas est fait : on dit le nouveau geste, quand la bulle est libre. */
  private finirDebuts(): void {
    const { s } = this;
    if (aSesDebuts(s.partie.etat)) this.debute = true;
    else if (this.debute && !s.message && !s.ecriture) {
      this.debute = false;
      const texte = this.conseilFin?.();
      this.conseilFin = null;
      if (texte) s.avis(texte, 'info', true);
    }
  }
  /** Ce qui l'a arrêté en route se dit une seule fois, quand la bulle est libre. */
  private ecouter(): void {
    const { s } = this;
    const a = avisJoueur(s.partie.etat);
    if (!a || a.cle === this.entendu || s.message || s.ecriture) return;
    this.entendu = a.cle;
    // La saison ne change pas d'un jour à l'autre : une fois suffit.
    if (/saison/.test(a.phrase) && s.recolte.dejaDite(a.phrase)) return;
    s.avis(a.phrase, 'info', true);
  }
}
