import type { Vec } from '../../rendu/contrat';
import type { IdRessource } from '../../donnees/ressources';
import { type LigneFiche, PAUSE } from './fiches';
import type { NomIcone } from './icones';
import type { GesteOutil } from './outils/types';
import type { Session } from './session';

/**
 * Le petit menu d'Agir : on tient le doigt sur une chose, ses actions paraissent à côté, toutes d'un coup. Glisser jusqu'à une ligne et
 * lever la lance ; lever sans avoir glissé laisse le menu ouvert, et l'on touche la ligne voulue. Sans élément de page : `rouleau.ts` le
 * dessine.
 */

export interface Cran {
  id: string;
  nom: string;
  detail: string;
  sorte: LigneFiche['sorte'];
  /** Ce que cela rapporte : son image sert d'icône. */
  donne?: IdRessource;
  icone: NomIcone;
  avancement?: number;
}
/** Ce que l'on peut faire sans donner d'ordre : lire, modifier, renoncer. */
const DETAILS: Cran = { id: '+details', nom: 'Détails', detail: '', sorte: 'proposee', icone: 'loupe' };
const MODIFIER: Cran = { id: '+modifier', nom: 'Modifier', detail: 'Ouvre Construire.', sorte: 'proposee', icone: 'construire' };
const ANNULER: Cran = { id: '+annuler', nom: 'Annuler', detail: '', sorte: 'proposee', icone: 'croix' };
const ICONES: Readonly<Record<string, NomIcone>> = {
  afficher: 'plume', aller: 'lieux', arreter: 'croix', avis: 'plume', batir: 'construire', champ: 'jardin', chauffer: 'soleil', commerce: 'commerce', conditions: 'commerce', couper: 'agir', culture: 'ble', debroussailler: 'serpe', devant: 'vite',
  dormir: 'lune', engager: 'valider', garnir: 'ajouter', ici: 'lieux', lit: 'meubler', maison: 'maison', manger: 'ble', marchand: 'commerce', montrer: 'agir', payer: 'commerce', prevenir: 'lieux', priorite: 'vite', renvoyer: 'accueil', risque: 'jardin',
  salaire: 'commerce', 'sol-reste': 'sol', supprimer: 'supprimer', toit: 'toit', travaux: 'heure', venir: 'moi', 'voir-avis': 'catalogue',
};
const POSTES: Readonly<Record<string, NomIcone>> = { sol: 'sol', mur: 'mur', cloison: 'mur', toit: 'toit', porte: 'porte', fenetre: 'fenetre' };
const iconeDe = (id: string): NomIcone => ICONES[id] ?? (id.startsWith('autre-') ? POSTES[id.split('-')[1]!] : undefined) ?? 'agir';

/** Le doigt parti plus loin que cela du menu et de son départ (px) : il renonce, lever ne fait rien. */
const DEHORS = 90;
/** Hauteur d'une ligne (px) : celle d'un doigt. */
export const LIGNE = 44;
/** Le titre seul, et chaque ligne de ce qui l'accompagne (px). */
const TETE = { titre: 34, sous: 15 };
const LARGEUR = { min: 150, max: 270 };
/** Autour du libellé : l'icône et les marges (px). */
const AUTOUR = 62;
/** Au-delà, le menu défile. */
const LIGNES_MAX = 7;
/** Entre le doigt, ou la souris, et le menu : la main ne le couvre pas. */
const ECART = { doigt: 34, souris: 10 };
/** Doigt au bord d'un menu trop long : il défile (px/s). */
const DEFILE = 190;
const RELIRE = 0.5;

export interface Place {
  x: number;
  y: number;
  l: number;
  h: number;
  /** Hauteur du titre, et nombre de lignes montrées. */
  tete: number;
  lignes: number;
}

export class Roulette {
  /** Où le doigt s'est posé (px) ; null : fermée. */
  private ancre: Vec | null = null;
  private crans_: Cran[] = [];
  titre = '';
  /** Sous le titre : où en est la chose, ou ce qui presse. */
  sous = '';
  /** Ligne visée ; -1 : aucune. */
  index = 0;
  /** Ce qui est passé au-dessus, dans un menu trop long (px). */
  defil = 0;
  /** Le doigt est sorti : lever n'aura aucun effet. */
  dehors = false;
  /** Le doigt est encore posé. */
  tenue = false;
  place: Place = { x: 0, y: 0, l: LARGEUR.min, h: 0, tete: TETE.titre, lignes: 0 };
  version = 0;
  /** Largeur d'un texte à l'écran (px) ; la page donne la vraie mesure. */
  mesurer: (texte: string, petit?: boolean) => number = (texte, petit) => texte.length * (petit ? 6.4 : 8);
  private modifiable = false;
  private attente = 0;
  private bord: -1 | 0 | 1 = 0;
  private doigt: Vec = { x: 0, y: 0 };

  constructor(private readonly s: Session) {}

  get ouverte(): boolean {
    return !!this.ancre;
  }
  get crans(): readonly Cran[] {
    return this.crans_;
  }
  get visee(): Cran | null {
    return this.crans_[this.index] ?? null;
  }

  /** `modifiable` : Construire saurait changer la chose qui est là. Faux s'il n'y a rien à y faire. */
  ouvrir(ecran: Vec, modifiable: boolean, tenue = true): boolean {
    this.modifiable = modifiable;
    this.ancre = null;
    this.index = 0;
    if (!this.lire()) return false;
    this.ancre = ecran;
    this.defil = 0;
    this.bord = 0;
    this.dehors = false;
    this.tenue = tenue;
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
    const lire = f.details !== null && (!!f.avance || !!f.jauges?.length || !!f.infos?.length);
    this.titre = f.titre;
    // Pour quelqu'un, ce qu'il fait ; pour une chose, où elle en est.
    this.sous = [f.details !== undefined && f.infos?.[0] ? f.infos.map((i) => [i.texte, i.etat].filter(Boolean).join(' : ')).join(' · ') : '', f.avance && `${f.avance.texte} · ${Math.floor(f.avance.part * 100 + 1e-6)} %`, f.note === PAUSE ? 'Le temps est en pause.' : f.note].filter(Boolean).join(' · ');
    this.crans_ = [...f.lignes.map(({ id, nom, court, detail, sorte, bouton, donne, avancement }): Cran => ({
      id, nom: sorte === 'demandee' && bouton === 'Arrêter' ? `Arrêter : ${nom.charAt(0).toLowerCase()}${nom.slice(1).replace(/ (pour|quand|ce|cette) .*/, '')}` : nom, detail: court ?? detail, sorte, icone: iconeDe(id), ...(donne && { donne }), ...(avancement !== undefined && { avancement }),
    })), ...(lire ? [DETAILS] : []), ...(this.modifiable ? [MODIFIER] : []), ANNULER];
    // La même ligne reste visée quand la liste change.
    const i = this.crans_.findIndex((c) => c.id === garde);
    if (this.ancre && garde && i >= 0) this.index = i;
    this.index = Math.min(this.index, this.crans_.length - 1);
    this.version++;
    return true;
  }
  /** À côté du doigt s'il y a la place, sinon au-dessus ; jamais dessous lui, jamais hors de la partie libre de l'écran. */
  private placer(): void {
    const a = this.ancre!;
    const z = this.s.camera.zone;
    const borner = (v: number, bas: number, haut: number): number => Math.max(bas, Math.min(Math.max(bas, haut), v));
    const voulue = Math.max(this.mesurer(this.titre) * 1.1 + 28, ...this.crans_.map((c) => Math.max(this.mesurer(c.nom), this.mesurer(c.detail, true) * 0.58) + AUTOUR));
    const l = Math.min(Math.ceil(borner(voulue, LARGEUR.min, LARGEUR.max)), z.x1 - z.x0 - 12);
    const deux = this.sous && this.mesurer(this.sous, true) > l - 28;
    const tete = TETE.titre + (this.sous ? TETE.sous * (deux ? 2 : 1) : 0);
    const haute = (n: number): number => tete + n * LIGNE + 2;
    const tenir = (libre: number): number => Math.max(1, Math.min(this.crans_.length, LIGNES_MAX, Math.floor((libre - tete - 2) / LIGNE)));
    const ecart = this.s.souris ? ECART.souris : ECART.doigt;
    const cotes = [a.x + ecart, a.x - ecart - l].filter((x) => x >= z.x0 + 6 && x + l <= z.x1 - 6);
    const enHauteur = tenir(z.y1 - z.y0 - 12);
    if (cotes.length) {
      const h = haute(enHauteur);
      this.place = { x: cotes[0]!, y: borner(a.y - h / 2, z.y0 + 6, z.y1 - 6 - h), l, h, tete, lignes: enHauteur };
    } else {
      const [dessus, dessous] = [a.y - ecart - z.y0 - 6, z.y1 - 6 - a.y - ecart];
      const enHaut = haute(this.crans_.length) <= dessus || dessus >= dessous;
      const lignes = tenir(enHaut ? dessus : dessous);
      const h = haute(lignes);
      this.place = { x: borner(a.x - l / 2, z.x0 + 6, z.x1 - 6 - l), y: borner(enHaut ? a.y - ecart - h : a.y + ecart, z.y0 + 6, z.y1 - 6 - h), l, h, tete, lignes };
    }
    this.montrerVisee();
  }

  private get defilMax(): number {
    return Math.max(0, (this.crans_.length - this.place.lignes) * LIGNE);
  }
  private montrerVisee(): void {
    const haut = Math.max(0, this.index) * LIGNE;
    this.defil = Math.max(0, Math.min(this.defilMax, Math.min(haut, Math.max(this.defil, haut - (this.place.lignes - 1) * LIGNE))));
  }
  private viser(i: number): void {
    if (i === this.index) return;
    this.index = i;
    if (i >= 0) this.s.vibrer(6);
    this.version++;
  }
  /** Molette, flèches : une ligne de plus ou de moins. */
  tourner(lignes: number): void {
    this.viser(Math.max(0, Math.min(this.crans_.length - 1, this.index + lignes)));
    this.montrerVisee();
  }
  viserId(id: string): void {
    const i = this.crans_.findIndex((c) => c.id === id);
    if (i < 0) return;
    this.viser(i);
    this.montrerVisee();
    this.version++;
  }
  /** Le doigt fait défiler un menu trop long resté ouvert, comme toute liste. */
  tirer(depuis: number, dy: number): void {
    this.defil = Math.max(0, Math.min(this.defilMax, depuis - dy));
    this.version++;
  }

  /** La ligne sous ce point (px) ; null hors du menu. */
  private sousLeDoigt(p: Vec): number | null {
    const { x, y, l, h, tete } = this.place;
    if (p.x < x || p.x > x + l || p.y < y || p.y > y + h) return null;
    return Math.max(0, Math.min(this.crans_.length - 1, Math.floor((p.y - y - tete + this.defil) / LIGNE)));
  }
  private suivreDoigt(depart: Vec): void {
    const p = this.doigt;
    const { x, y, l, h, tete } = this.place;
    const i = this.sousLeDoigt(p);
    this.bord = i === null ? 0 : p.y > y + h - 20 ? 1 : p.y < y + tete + 20 ? -1 : 0;
    const loin = Math.hypot(Math.max(x - p.x, 0, p.x - x - l), Math.max(y - p.y, 0, p.y - y - h));
    const dehors = i === null && loin > 30 && Math.hypot(p.x - depart.x, p.y - depart.y) > DEHORS;
    if (dehors !== this.dehors) {
      this.dehors = dehors;
      this.version++;
    }
    this.viser(i ?? -1);
  }
  /** Le doigt qui a ouvert le menu glisse sans s'être levé. */
  geste(depart: Vec): GesteOutil {
    return {
      auDeuxieme: 'annuler',
      defile: false,
      bouger: (p) => {
        this.doigt = p;
        this.suivreDoigt(depart);
      },
      finir: () => {
        if (this.dehors) return this.fermer();
        if (this.index >= 0 && this.sousLeDoigt(this.doigt) !== null) return this.lancer();
        // Pas encore sur le menu : il reste ouvert, à toucher.
        this.tenue = false;
        this.bord = 0;
        this.viser(0);
      },
      annuler: () => this.fermer(),
    };
  }

  /** Lance l'action visée, ou celle-ci. */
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
    if (!this.ancre) return;
    if (this.bord && this.tenue && this.defilMax) {
      this.tirer(this.defil, -this.bord * DEFILE * dt);
      const i = this.sousLeDoigt(this.doigt);
      if (i !== null) this.viser(i);
    }
    if ((this.attente -= dt) > 0) return;
    this.attente = RELIRE;
    const avant = JSON.stringify([this.crans_, this.titre, this.sous]);
    const { version } = this;
    const [n, avecSous] = [this.crans_.length, !!this.sous];
    if (!this.lire()) return this.fermer();
    if (JSON.stringify([this.crans_, this.titre, this.sous]) === avant) this.version = version;
    // Une ligne de plus ou de moins : jamais de vide, ni de ligne coupée. Sous un doigt posé, rien ne bouge.
    else if (!this.tenue && (n !== this.crans_.length || avecSous !== !!this.sous)) this.placer();
  }
}
