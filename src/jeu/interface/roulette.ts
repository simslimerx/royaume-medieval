import type { Vec } from '../../rendu/contrat';
import type { IdRessource } from '../../donnees/ressources';
import type { LigneFiche } from './fiches';
import type { GesteOutil } from './outils/types';
import type { Session } from './session';

/**
 * La barre roulante d'Agir : on tient le doigt sur une chose, ses actions paraissent à côté. Glisser sans lever les fait défiler, celle du
 * milieu est la bonne ; lever le doigt la lance. Lever sans avoir glissé laisse la barre ouverte : on touche alors l'action voulue. Sans
 * élément de page : `rouleau.ts` la dessine.
 */

export interface Cran {
  id: string;
  nom: string;
  detail: string;
  sorte: LigneFiche['sorte'];
  donne?: IdRessource;
  avancement?: number;
}
/** Ce que l'on peut faire sans donner d'ordre : lire, modifier, renoncer. */
const DETAILS: Cran = { id: '+details', nom: 'Détails', detail: 'Tout ce qu’il faut savoir.', sorte: 'proposee' };
const MODIFIER: Cran = { id: '+modifier', nom: 'Modifier', detail: 'Ouvre Construire sur cette chose.', sorte: 'proposee' };
const ANNULER: Cran = { id: '+annuler', nom: 'Annuler', detail: 'Ne rien faire.', sorte: 'proposee' };

/** Le doigt parcourt tant de pixels d'un cran au suivant. */
export const PAS_DOIGT = 38;
/** Le doigt parti de côté, plus loin que cela (px) : il est dehors, lever ne fait rien. */
const DEHORS = 130;
/** Hauteurs (px) : la ligne du milieu, les autres, et la tête. */
export const HAUTEUR = { milieu: 62, autre: 44, tete: 46 };
const LARGEUR = 292;
/** Entre le doigt et la barre : on la voit, la main ne la couvre pas. */
const ECART = 52;
const RELIRE = 0.5;

export interface Place {
  x: number;
  y: number;
  l: number;
  h: number;
  /** Lignes montrées de chaque côté de celle du milieu. */
  autour: 1 | 2;
}

export class Roulette {
  /** Où le doigt s'est posé (px) ; null : fermée. */
  private ancre: Vec | null = null;
  private crans_: Cran[] = [];
  titre = '';
  /** Sous le titre : où en est la chose, ou ce qui presse. */
  sous = '';
  /** Cran visé, avec sa fraction pendant que le doigt glisse. */
  position = 0;
  /** Le doigt est sorti : lever n'aura aucun effet. */
  dehors = false;
  /** Le doigt est encore posé. */
  tenue = false;
  place: Place = { x: 0, y: 0, l: LARGEUR, h: 0, autour: 2 };
  version = 0;
  private modifiable = false;
  private attente = 0;

  constructor(private readonly s: Session) {}

  get ouverte(): boolean {
    return !!this.ancre;
  }
  get crans(): readonly Cran[] {
    return this.crans_;
  }
  get index(): number {
    return Math.max(0, Math.min(this.crans_.length - 1, Math.round(this.position)));
  }
  get visee(): Cran | null {
    return this.crans_[this.index] ?? null;
  }

  /** `modifiable` : Construire saurait changer la chose qui est là. Faux s'il n'y a rien à y faire. */
  ouvrir(ecran: Vec, modifiable: boolean): boolean {
    this.modifiable = modifiable;
    if (!this.lire()) return false;
    this.ancre = ecran;
    this.position = 0;
    this.dehors = false;
    this.tenue = true;
    this.attente = RELIRE;
    this.placer();
    this.s.vibrer(12);
    this.s.version++;
    return true;
  }
  private lire(): boolean {
    const f = this.s.recolte.lire();
    if (!f) return false;
    const garde = this.visee?.id;
    const lire = !!f.avance || !!f.jauges?.length || !!f.infos?.length;
    this.titre = f.titre;
    this.sous = [f.avance && `${f.avance.texte} · ${Math.floor(f.avance.part * 100 + 1e-6)} %`, f.note].filter(Boolean).join(' · ');
    this.crans_ = [...f.lignes.map(({ id, nom, detail, sorte, bouton, donne, avancement }): Cran => ({
      id, nom: sorte === 'demandee' && bouton === 'Arrêter' ? `Arrêter : ${nom.charAt(0).toLowerCase()}${nom.slice(1)}` : nom, detail, sorte, ...(donne && { donne }), ...(avancement !== undefined && { avancement }),
    })), ...(lire ? [DETAILS] : []), ...(this.modifiable ? [MODIFIER] : []), ANNULER];
    // Le même travail reste au milieu quand la liste change.
    const i = this.crans_.findIndex((c) => c.id === garde);
    if (this.ancre && garde && i >= 0 && i !== this.index) this.position = i;
    this.position = Math.min(this.position, this.crans_.length - 1);
    this.version++;
    return true;
  }
  /** Au-dessus du doigt sur un téléphone debout, à côté s'il y a la place ; jamais dessous lui, jamais hors de la partie libre de l'écran. */
  private placer(): void {
    const a = this.ancre!;
    const z = this.s.camera.zone;
    const l = Math.min(LARGEUR, z.x1 - z.x0 - 16);
    const haute = (autour: 1 | 2): number => HAUTEUR.tete + HAUTEUR.milieu + 2 * autour * HAUTEUR.autre;
    const borner = (v: number, bas: number, haut: number): number => Math.max(bas, Math.min(Math.max(bas, haut), v));
    const cotes = [a.x + ECART, a.x - ECART - l].filter((x) => x >= z.x0 + 6 && x + l <= z.x1 - 6);
    const libre = z.y1 - z.y0 - 12;
    if (cotes.length) {
      const autour = haute(2) <= libre ? 2 : 1;
      const h = haute(autour);
      this.place = { x: cotes[0]!, y: borner(a.y - h / 2, z.y0 + 6, z.y1 - 6 - h), l, h, autour };
      return;
    }
    const x = borner(a.x - l / 2, z.x0 + 8, z.x1 - 8 - l);
    const [dessus, dessous] = [a.y - ECART - z.y0 - 6, z.y1 - 6 - a.y - ECART];
    const autour = haute(2) <= Math.max(dessus, dessous) ? 2 : 1;
    const h = haute(autour);
    const y = h <= dessus || dessus >= dessous ? a.y - ECART - h : a.y + ECART;
    this.place = { x, y: borner(y, z.y0 + 6, z.y1 - 6 - h), l, h, autour };
  }

  private viser(position: number): void {
    const avant = this.index;
    this.position = Math.max(0, Math.min(this.crans_.length - 1, position));
    if (this.index !== avant) this.s.vibrer(6);
    this.version++;
  }
  /** Molette, flèches : un cran de plus ou de moins. */
  tourner(crans: number): void {
    this.viser(this.index + crans);
  }
  viserId(id: string): void {
    const i = this.crans_.findIndex((c) => c.id === id);
    if (i >= 0) this.viser(i);
  }
  /** Le doigt glisse directement sur la barre restée ouverte : elle suit le doigt, comme toute liste. */
  tirer(depuis: number, dy: number): void {
    this.viser(depuis - dy / HAUTEUR.autre);
  }
  poserCran(): void {
    this.viser(this.index);
  }

  /** Le doigt qui a ouvert la barre glisse sans s'être levé. */
  geste(depart: Vec): GesteOutil {
    const debut = this.position;
    return {
      auDeuxieme: 'annuler',
      defile: false,
      bouger: (p) => {
        const { x, l, y, h } = this.place;
        const dessus = p.x >= x && p.x <= x + l && p.y >= y && p.y <= y + h;
        const dehors = Math.abs(p.x - depart.x) > DEHORS && !dessus;
        if (dehors !== this.dehors) {
          this.dehors = dehors;
          this.version++;
        }
        if (!dehors) this.viser(debut + (p.y - depart.y) / PAS_DOIGT);
      },
      finir: () => (this.dehors ? this.fermer() : this.lancer()),
      annuler: () => this.fermer(),
    };
  }

  /** Lance l'action du milieu, ou celle-ci. */
  lancer(id = this.visee?.id): void {
    const c = this.crans_.find((x) => x.id === id);
    const { ancre, s } = this;
    this.fermer();
    if (!c || !ancre || c.id === ANNULER.id) return;
    if (c.id === DETAILS.id) return s.recolte.detailler();
    if (c.id === MODIFIER.id) return void s.modifier(ancre);
    if (c.sorte === 'refusee') {
      s.nouvelleAction();
      return s.avis(c.detail, 'limite', true);
    }
    s.recolte.faire(c.id);
    s.vibrer(10);
    if (!s.message && !s.recolte.muette(c.id)) s.avis(c.sorte === 'demandee' ? 'C’est arrêté.' : `${c.nom} : c’est noté.`);
  }
  fermer(): void {
    if (!this.ancre) return;
    this.ancre = null;
    this.tenue = false;
    this.version++;
    this.s.version++;
  }
  suivre(dt: number): void {
    if (!this.ancre || (this.attente -= dt) > 0) return;
    this.attente = RELIRE;
    const avant = JSON.stringify([this.crans_, this.titre, this.sous]);
    const { version } = this;
    if (!this.lire()) return this.fermer();
    if (JSON.stringify([this.crans_, this.titre, this.sous]) === avant) this.version = version;
  }
}
