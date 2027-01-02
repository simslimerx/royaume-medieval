import type { Vec } from '../../rendu/contrat';
import type { PlanMaison } from '../../modele';
import { GRENIER, NOMS_NIVEAU, etageDe, niveauxDe } from '../../modele';
import { boiteMaison } from '../../modele/etat';
import { vueOutils } from '../../modele/chantier-etages';
import { maisonAuNiveau } from '../../simulation/niveaux-marche';
import { ID_JOUEUR, enTravaux, niveauPret, niveauxDuPays, plancherSous, solDuNiveau } from '../../simulation';
import { bouton, h } from './dom';
import type { Session } from './session';
import { aPlat, meubleSous } from './outils/emprise';

/**
 * Regarder les maisons à un étage. Tout le pays montre le même : une maison plus basse y montre son toit. Une petite colonne paraît quand on est tout
 * près d'une maison qui a des étages ; reculer referme tout. Dans Construire, les outils travaillent à l'étage montré (`Partie.niveau`).
 */

/** En deçà (px par mètre), on est trop loin : les boutons s'en vont, et tout se referme. */
export const ECHELLE_NIVEAUX = 22;
/** Plus loin du milieu de l'écran (m), une maison n'est pas celle que l'on regarde. */
const LOIN = 9;
/** Entre deux relectures (s). */
const RELIRE = 0.15;
export const signeNiveau = (n: number): string => (n === GRENIER ? 'G' : n < 0 ? `−${-n}` : String(n));

export class RegardNiveaux {
  /** Le niveau montré ; null : rien n'est ouvert, on voit les toits. */
  n: number | null = null;
  /** Tous ceux du pays, de haut en bas ; vide : aucune maison n'a d'étage. */
  liste: readonly number[] = [];
  /** La colonne est là. */
  visible = false;
  /** La maison que l'on regarde : la plus près du milieu de l'écran. */
  maison: PlanMaison | null = null;
  private attente = 0;
  private lui = 0;
  private lues: unknown = null;

  constructor(private readonly s: Session) {}

  /** Le niveau que doivent montrer le moteur et les outils ; 0 : celui de toujours. */
  get haut(): number {
    return this.n ?? 0;
  }
  /** La maison que l'on regarde a-t-elle ce niveau ? En visite, il faut qu'il soit bâti : avant, il n'y a rien à y voir ; sauf un sous-sol, que l'on regarde creuser. */
  a(n: number): boolean {
    return !!this.maison && niveauxDe(this.maison).includes(n) && (!this.s.visite || niveauPret(this.s.partie.reel, this.maison, n) || enTravaux(this.s.partie.reel, this.maison, n));
  }
  /** Un bouton : ce niveau, ou, sur celui qui est ouvert, tout se referme. */
  choisir(n: number | null): void {
    const { s } = this;
    if (!s.visite && s.traceDabord()) return;
    this.montrer(n !== null && n === this.n ? null : n);
    s.vibrer(8);
  }
  montrer(n: number | null): void {
    if (n === this.n) return;
    const { s } = this;
    s.changerNiveau(() => { this.n = n; this.accorder(); });
    this.ouvrirTout(n === 0);
  }
  /** Le bas de toutes les maisons, ouvert ou fermé d'un seul geste. */
  ouvrirTout(ouvre: boolean): void {
    const { s } = this;
    for (const m of s.partie.reel.maisons) if (ouvre) s.toits.add(m.id); else s.toits.delete(m.id);
    if (ouvre !== (this.n === 0)) this.montrer(ouvre ? 0 : null);
  }
  /** Les outils de Construire suivent ; en visite, la partie se lit toujours entière. */
  accorder(): void {
    const { s } = this;
    s.partie.niveau = s.visite || s.outil === 'terrain' ? 0 : this.haut;
  }
  /** Quelqu'un que l'on ne voit pas au niveau montré. */
  cache(g: { auNiveau?: number; maisonId?: string }): boolean {
    if (!this.liste.length) return false;
    const ici = g.auNiveau ?? 0;
    if (ici === this.haut) return false;
    if (ici) return true;
    const h = g.maisonId === undefined ? undefined : this.s.partie.reel.maisons.find((x) => x.id === g.maisonId);
    return !!h && !!etageDe(h, this.haut);
  }
  /** Ce point est-il sur le plancher montré, là-haut ? */
  sous(p: Vec): boolean {
    const { reel } = this.s.partie;
    return !!this.n && (!!maisonAuNiveau(reel, p, this.n) || plancherSous(reel, p, this.n));
  }
  /** Le meuble de là-haut sous ce point. */
  meuble(p: Vec): { meubleId: string } | null {
    const vue = vueOutils(this.s.partie.reel, this.haut);
    const c = meubleSous(vue, p, { tolerance: 0, toitsOuverts: vue.maisons.map((h) => h.id) });
    return c && !aPlat(vue.meubles.find((m) => m.id === c.meubleId)?.type ?? '') ? { meubleId: c.meubleId } : null;
  }
  /** Où envoyer quelqu'un au niveau montré (`allerA`). */
  get sol(): number | undefined {
    return this.n ? solDuNiveau(this.n) : undefined;
  }

  /** À chaque image ; ne regarde que quelques fois par seconde. */
  avancer(dt: number): void {
    if ((this.attente -= dt) > 0) return;
    this.attente = RELIRE;
    const { s } = this;
    const { reel } = s.partie;
    if (this.lues !== reel.maisons) {
      this.lues = reel.maisons;
      const liste = niveauxDuPays(reel.maisons);
      if (liste.join() !== this.liste.join()) { this.liste = liste; s.version++; }
    }
    const la = this.liste.length ? (reel.simulation?.personnes.find((p) => p.id === ID_JOUEUR)?.auNiveau ?? 0) : 0;
    if (!this.liste.length) {
      if (this.n !== null) this.montrer(null);
      return this.paraitre(false, null);
    }
    const pres = s.camera.vue.echelle >= ECHELLE_NIVEAUX && s.outil !== 'terrain' && !s.etages.visible && !s.etages.n;
    const maison = this.regardee();
    // L'écran suit le personnage du joueur quand il change de niveau, s'il est sous nos yeux.
    if (la !== this.lui) {
      this.lui = la;
      if (pres && s.visite && this.voitLeJoueur()) this.montrer(la);
    }
    // En plein ouvrage, on reste où l'on bâtit.
    const occupe = !s.visite && (!!s.geste || !!s.placement || s.partie.enTrace || s.trace.coins > 0);
    if (!occupe && this.n !== null && (!pres || !this.liste.includes(this.n))) this.montrer(null);
    this.paraitre((pres || (occupe && this.n !== null)) && !s.ecriture && (this.n !== null || (!!maison && !!maison.etages)), maison);
  }
  private paraitre(visible: boolean, maison: PlanMaison | null): void {
    if (visible === this.visible && maison === this.maison) return;
    [this.visible, this.maison] = [visible, maison];
    this.s.version++;
  }
  /** La maison la plus près du milieu de l'écran. */
  regardee(): PlanMaison | null {
    const { camera, partie } = this.s;
    const z = camera.zone;
    const q = camera.versMonde({ x: (z.x0 + z.x1) / 2, y: (z.y0 + z.y1) / 2 });
    let mieux: PlanMaison | null = null;
    let d = LOIN;
    for (const m of partie.reel.maisons) {
      const b = boiteMaison(m);
      const e = Math.hypot((b.x0 + b.x1) / 2 - q.x, (b.y0 + b.y1) / 2 - q.y);
      if (e < d) [mieux, d] = [m, e];
    }
    return mieux;
  }
  private voitLeJoueur(): boolean {
    const p = this.s.promeneur.ou();
    const { zone: z } = this.s.camera;
    const q = p && this.s.camera.versEcran(p);
    return !!q && q.x > z.x0 && q.x < z.x1 && q.y > z.y0 && q.y < z.y1;
  }
}

/** Le temps que la colonne met à s'en aller (ms), comme dans `styles/etages.css`. */
const DEPART = 350;
/** La colonne : du grenier au sous-sol. Grisé : la maison que l'on regarde n'a pas ce niveau. */
export function creerNiveaux(s: Session): { element: HTMLElement; suivre(): void } {
  const { niveaux: r } = s;
  const element = h('div', 'etages maison');
  element.setAttribute('role', 'group');
  element.setAttribute('aria-label', 'Étages des maisons');
  element.hidden = element.inert = true;
  let vu = '';
  let boutons = '';
  let la = false;
  let depart = 0;
  return {
    element,
    suivre() {
      const montre = r.visible && !s.tiroir;
      if (montre !== la) {
        la = montre;
        element.inert = !montre;
        clearTimeout(depart);
        if (montre) {
          element.hidden = false;
          // Le navigateur doit l'avoir posée au bord avant qu'elle n'en parte.
          void element.offsetWidth;
        } else depart = window.setTimeout(() => { element.hidden = true; }, DEPART);
        element.classList.toggle('la', montre);
      }
      if (!montre) return;
      const cle = JSON.stringify([r.liste, r.n, r.liste.map((n) => r.a(n))]);
      if (cle === vu) return;
      vu = cle;
      const l = r.liste.join();
      if (l !== boutons) {
        boutons = l;
        element.replaceChildren(...r.liste.map((n) => { const b = bouton('niveau', () => r.choisir(n), signeNiveau(n)); b.dataset.niveau = String(n); return b; }));
      }
      r.liste.forEach((n, i) => {
        const b = element.children[i] as HTMLButtonElement;
        b.setAttribute('aria-pressed', String(n === r.n));
        b.setAttribute('aria-label', NOMS_NIVEAU[n] ?? '');
        // Celui qui est ouvert se touche toujours, pour le refermer.
        b.disabled = n !== r.n && !r.a(n);
      });
    },
  };
}
