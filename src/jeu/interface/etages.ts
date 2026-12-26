import type { Vec } from '../../rendu/contrat';
import type { Boite } from '../../rendu/formes';
import type { EtatJeu } from '../contrat';
import { bouton, h } from './dom';
import { icone } from './icones';
import { ID_JOUEUR, type SelecteurDEtage, fleches } from './lectures';
import type { Session } from './session';
import './styles/etages.css';

/**
 * Regarder un lieu qui a plusieurs étages : lequel est à l'écran, qui l'on suit, et la petite colonne pour en changer. Rien ici ne sait ce
 * qu'est ce lieu : une mine aujourd'hui (`mine.ts`), une maison à étages plus tard. 0 : dehors, ou le rez-de-chaussée.
 */
export interface LieuAEtages {
  selecteur: SelecteurDEtage;
  /** L'étage où est chacun, par identifiant. */
  ou: Readonly<Record<string, number>>;
  /** Une partie du lieu est-elle dans ce rectangle (m) ? */
  enVue(b: Boite): boolean;
  /** Ce point appartient-il à l'étage montré, plutôt qu'au pays autour ? */
  sous(p: Vec, n: number): boolean;
  /** Une entrée ou une échelle sous le doigt : l'étage où elle mène ; null : rien de tel. `marge` : l'épaisseur du doigt (m). */
  passage(p: Vec, n: number, marge: number): number | null;
}

/** Écart entre deux relectures (s). */
const RELIRE = 0.2;
/** Le lieu sorti de l'écran depuis tant de temps (s) : on est revenu dehors. */
const PERDU = 1.5;

export class RegardEtages {
  /** Le lieu du moment ; null : aucun lieu à étages dans ce pays. */
  lieu: LieuAEtages | null = null;
  /** L'étage à l'écran. */
  n = 0;
  /** La colonne est là. */
  visible = false;
  /** Le personnage du joueur est à un autre étage que celui que l'on regarde. */
  luiAilleurs = false;
  /** Le joueur a choisi un étage où n'est pas celui qu'il suivait : l'écran y reste. */
  private choisi = false;
  private suivi: string = ID_JOUEUR;
  private attente = 0;
  private perdu = 0;
  private lu: unknown = null;

  constructor(private readonly s: Session, private readonly lire: (etat: EtatJeu) => LieuAEtages | null) {}

  /** À donner au moteur ; rien : aucun lieu à étages. */
  get affichage(): { lieu: string; n: number } | null {
    return this.lieu && { lieu: this.lieu.selecteur.lieu, n: this.n };
  }
  sous(p: Vec): boolean {
    return this.n !== 0 && !!this.lieu?.sous(p, this.n);
  }
  passage(p: Vec): number | null {
    return this.lieu?.passage(p, this.n, this.s.camera.metres(8)) ?? null;
  }
  etageDe(id: string): number {
    return this.lieu?.ou[id] ?? 0;
  }
  /** Voit-on, à l'étage montré, quelqu'un qui est à celui-ci ? Du premier étage, on voit encore le pays devant l'entrée. */
  montre(id: string): boolean {
    const n = this.etageDe(id);
    return n === this.n || (this.n === -1 && n === 0);
  }

  /** Le joueur choisit un étage : une pastille, une flèche, une échelle, une entrée. */
  choisir(n: number): void {
    if (!this.lieu?.selecteur.niveaux.some((x) => x.n === n)) return;
    this.suivi = ID_JOUEUR;
    this.choisi = this.etageDe(ID_JOUEUR) !== n;
    this.montrer(n);
  }
  /** L'écran va sur cette personne : il passe à son étage et la suit d'un étage à l'autre. */
  suivre(id: string = ID_JOUEUR): void {
    this.relire();
    this.suivi = id;
    this.choisi = false;
    this.perdu = 0;
    this.montrer(this.etageDe(id));
  }
  /** On fait autre chose que visiter. */
  fermer(): void {
    this.choisi = false;
    this.suivi = ID_JOUEUR;
    this.montrer(0);
  }
  private montrer(n: number): void {
    this.perdu = 0;
    if (n === this.n) return;
    this.n = n;
    // Ce qui était ouvert parlait d'un autre étage.
    this.s.roulette.fermer();
    if (this.s.tiroir === 'recolte') this.s.tiroir = null;
    this.s.changerEtage(n);
    this.regarder();
    this.s.version++;
  }
  private relire(): void {
    const { etat } = this.s.partie;
    if (etat.simulation === this.lu) return;
    this.lu = etat.simulation;
    this.lieu = this.lire(etat);
  }
  /** Le rectangle du monde que rien ne cache. */
  private get boite(): Boite {
    const { camera } = this.s;
    const z = camera.zone;
    const [a, b] = [camera.versMonde({ x: z.x0, y: z.y0 }), camera.versMonde({ x: z.x1, y: z.y1 })];
    return { x0: a.x, y0: a.y, x1: b.x, y1: b.y };
  }
  private voit(id: string): boolean {
    const p = this.s.recolte.ouEst(id);
    const b = this.boite;
    return !!p && p.x > b.x0 && p.x < b.x1 && p.y > b.y0 && p.y < b.y1;
  }
  private regarder(): void {
    const la = this.etageDe(ID_JOUEUR);
    const visible = !!this.lieu && this.s.etagesPermis && (this.n !== 0 || this.s.traceDessous || (la !== 0 && this.voit(ID_JOUEUR)));
    const ailleurs = !!this.lieu && !this.montre(ID_JOUEUR);
    if (visible === this.visible && ailleurs === this.luiAilleurs) return;
    [this.visible, this.luiAilleurs] = [visible, ailleurs];
    this.s.version++;
  }

  /** À chaque image ; ne regarde que cinq fois par seconde. */
  avancer(dt: number): void {
    this.perdu += dt;
    if ((this.attente -= dt) > 0) return;
    this.attente = RELIRE;
    this.relire();
    const { s, lieu } = this;
    if (!lieu || !s.etagesPermis) {
      if (this.n) this.fermer();
      return this.regarder();
    }
    const la = !s.deLoin && lieu.enVue(this.boite);
    if (la) this.perdu = 0;
    else if (this.n && this.perdu > PERDU) this.fermer();
    if (!lieu.selecteur.niveaux.some((x) => x.n === this.n)) this.montrer(0);
    // En traçant, on reste où l'on trace.
    if (la && s.traceDessous) {
      if (!this.n && !this.choisi) this.montrer(-1);
    } else if (la && s.visite) {
      const sien = this.etageDe(this.suivi);
      if (sien === this.n) this.choisi = false;
      else if (!this.choisi && this.voit(this.suivi)) this.montrer(sien);
    }
    this.regarder();
  }
}

const signe = (n: number): string => (n < 0 ? `−${-n}` : String(n));

/** La colonne : une flèche, les étages de haut en bas, une flèche. Un point rouge dit où est le personnage du joueur. */
export function creerSelecteur(s: Session): { element: HTMLElement; suivre(): void } {
  const { etages: r } = s;
  const liste = h('div', 'niveaux');
  const fleche = (sens: 'haut' | 'bas'): HTMLButtonElement => {
    const b = bouton('fleche-etage', () => {
      const vers = r.lieu && fleches(r.lieu.selecteur, r.n)[sens];
      if (vers !== null) r.choisir(vers);
    }, icone(sens === 'haut' ? 'monter' : 'descendre'));
    b.setAttribute('aria-label', sens === 'haut' ? 'L’étage du dessus' : 'L’étage du dessous');
    return b;
  };
  const [haut, bas] = [fleche('haut'), fleche('bas')];
  const element = h('div', 'etages', haut, liste, bas);
  element.setAttribute('role', 'group');
  element.setAttribute('aria-label', 'Étages');
  element.hidden = true;
  let vu = '';
  let niveaux = '';
  return {
    element,
    suivre() {
      const montre = r.visible && !!r.lieu && !s.tiroir && !s.ecriture;
      if (element.hidden === montre) element.hidden = !montre;
      if (!montre) return;
      const { selecteur } = r.lieu!;
      const lui = r.etageDe(ID_JOUEUR);
      const cle = JSON.stringify([selecteur, r.n, lui]);
      if (cle === vu) return;
      vu = cle;
      const l = selecteur.niveaux.map((x) => x.n).join();
      if (l !== niveaux) {
        niveaux = l;
        element.classList.toggle('long', selecteur.niveaux.length > 4);
        liste.replaceChildren(...selecteur.niveaux.map((x) => bouton('niveau', () => r.choisir(x.n), signe(x.n))));
      }
      selecteur.niveaux.forEach((x, i) => {
        const b = liste.children[i] as HTMLButtonElement;
        b.setAttribute('aria-pressed', String(x.n === r.n));
        b.classList.toggle('lui', x.n === lui);
        b.setAttribute('aria-label', [x.nom, x.n === lui && 'ton personnage y est', x.ouvrage && 'on y creuse'].filter(Boolean).join(', '));
        // Trop d'étages pour l'écran : celui que l'on regarde reste sous les yeux.
        if (x.n === r.n) liste.scrollTop = Math.max(0, b.offsetTop - liste.offsetTop - (liste.clientHeight - b.offsetHeight) / 2);
      });
      const f = fleches(selecteur, r.n);
      haut.disabled = f.haut === null;
      bas.disabled = f.bas === null;
    },
  };
}
