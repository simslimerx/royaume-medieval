import { batis, contourMur, poseMonde } from '../../../modele';
import type { Vec } from '../../../rendu/contrat';
import { boite } from '../../../rendu/formes';
import type { Session } from '../session';
import { type Posable, poseur } from './poser';
import type { Suivi } from './suivi';
import type { GesteOutil } from './types';

/**
 * Placer : la chose se montre là où elle irait, on la glisse ou l'on touche l'endroit, et rien n'est bâti avant « Bâtir ». Ensuite, rien
 * ne reste en main.
 */

/** Autour du fantôme, le doigt le prend ; plus loin, il bouge la carte (px). */
const PRISE = 34;
/** Entre deux relectures de la partie, qui continue pendant ce temps (s). */
const RELIRE = 0.6;

export class Placement {
  /** L'endroit visé (m) ; null : on n'a pas encore choisi. */
  ou: Vec | null = null;
  private suivi: Suivi | null = null;
  private relire = 0;
  private etat: unknown = null;

  constructor(private readonly s: Session, public main: Posable) {}

  /** Irait-elle bien ici ? */
  get bon(): boolean {
    return !!this.suivi?.reussi;
  }
  viser(p: Vec): void {
    const { s } = this;
    this.ou = p;
    this.suivi = poseur(s, this.main);
    this.etat = s.partie.etat;
    this.suivi.bouger(s.camera.versEcran(p));
    this.relire = RELIRE;
    s.version++;
  }
  /** Tournée, ou changée de modèle : on la remontre au même endroit. */
  revoir(m: Posable = this.main): void {
    this.main = m;
    if (this.ou) this.viser(this.ou);
  }
  /** Le tiroir se referme : la place se choisit quand la carte est à nouveau grande. */
  private attente: { images: number; pres: Vec | undefined; acote: boolean } | null = null;
  /** `acote` : la même chose vient d'être bâtie en `pres` ; celle-ci va à côté, pas dessus. */
  attendre(pres?: Vec, acote = false): void {
    this.attente = { images: 2, pres, acote };
  }
  /** La vie continue : quelqu'un a pu bâtir là, ou un arbre tomber. */
  suivre(dt: number): void {
    if (this.attente && !this.ou && !this.s.geste && --this.attente.images <= 0) {
      const { pres, acote } = this.attente;
      this.attente = null;
      return this.proposer(pres, acote);
    }
    if (!this.ou || this.s.geste || (this.relire -= dt) > 0) return;
    this.relire = RELIRE;
    if (this.s.partie.etat !== this.etat) this.viser(this.ou);
  }
  /** « Bâtir ». Faux si la place ne va pas : la phrase dit pourquoi. */
  batir(): boolean {
    const { s, ou } = this;
    if (!ou) return false;
    const pas = s.partie.pas;
    const g = poseur(s, this.main);
    g.bouger(s.camera.versEcran(ou));
    // Elle n'est plus en attente : la pose elle-même peut ouvrir autre chose (une pancarte à écrire).
    this.oublier();
    g.finir();
    if (s.partie.pas === pas) {
      if (s.placement === this) this.viser(ou);
      return false;
    }
    return true;
  }
  oublier(): void {
    this.ou = null;
    this.suivi = null;
    this.s.guides = { marques: [] };
  }
  /** Le fantôme suit le doigt ; à côté de lui, la carte bouge. */
  geste(depart: Vec, depuisLeTiroir = false): GesteOutil | null {
    const { s, ou } = this;
    const c = this.contour();
    if (!depuisLeTiroir && (!ou || !c || depart.x < c.x0 - PRISE || depart.x > c.x1 + PRISE || depart.y < c.y0 - PRISE || depart.y > c.y1 + PRISE)) return null;
    const centre = ou && !depuisLeTiroir ? s.camera.versEcran(ou) : depart;
    const d = { x: centre.x - depart.x, y: centre.y - depart.y };
    const avant = ou;
    return {
      defile: true, auDeuxieme: 'finir',
      bouger: (doigt) => this.viser(s.camera.versMonde({ x: doigt.x + d.x, y: doigt.y + d.y })),
      finir: () => {},
      annuler: () => { if (avant) this.viser(avant); else this.oublier(); },
    };
  }
  /** Ce qu'il couvre à l'écran (px). */
  private contour(): { x0: number; y0: number; x1: number; y1: number } | null {
    const { s, ou } = this;
    if (!ou) return null;
    const p = s.camera.versEcran(ou);
    const vu = s.guides.cible ? s.boiteDe(s.guides.cible, s.guides.apercu ?? s.partie.etat) : null;
    const rouge = s.guides.marques.filter((m) => m.style === 'erreur').flatMap((m) => m.points);
    const b = vu ?? (rouge.length > 2 ? boite(rouge) : null);
    if (!b) return { x0: p.x, y0: p.y, x1: p.x, y1: p.y };
    const [a, z] = [s.camera.versEcran({ x: b.x0, y: b.y0 }), s.camera.versEcran({ x: b.x1, y: b.y1 })];
    return { x0: Math.min(a.x, p.x), y0: Math.min(a.y, p.y), x1: Math.max(z.x, p.x), y1: Math.max(z.y, p.y) };
  }
  /** La première place où elle va, au plus près du milieu de ce que l'on voit ; à défaut, le milieu, en rouge. */
  proposer(voulu?: Vec, acote = false): void {
    const { s } = this;
    const z = s.camera.zone;
    const v = voulu && s.camera.versEcran(voulu);
    // On a pu regarder ailleurs depuis.
    const pres = v && v.x > z.x0 && v.x < z.x1 && v.y > z.y0 && v.y < z.y1 ? voulu : undefined;
    const milieu = pres ?? s.camera.milieuChezSoi();
    const c = s.camera.versEcran(milieu);
    // Chez soi n'est pas à l'écran : on y va.
    const loin = !pres && (c.x < z.x0 || c.x > z.x1 || c.y < z.y0 || c.y > z.y1);
    if (loin) s.camera.montrer({ x0: milieu.x - 4, y0: milieu.y - 4, x1: milieu.x + 4, y1: milieu.y + 4 });
    const vues = (pres && acote ? this.voisines(milieu) : this.places(milieu)).filter((p) => { if (pres || loin) return true; const q = s.camera.versEcran(p); return q.x > z.x0 + 20 && q.x < z.x1 - 20 && q.y > z.y0 + 20 && q.y < z.y1 - 20; });
    // On essaie sans rien dire : seule la place retenue a sa phrase.
    s.sansDire(() => {
      for (const p of vues) {
        this.viser(p);
        if (this.bon) break;
      }
    });
    if (!this.bon) this.viser(vues[0] ?? milieu);
  }
  /** Tout autour de la dernière, à la distance de sa propre taille. */
  private voisines(c: Vec): Vec[] {
    const { s } = this;
    s.sansDire(() => this.viser(c));
    const b = s.guides.cible ? s.boiteDe(s.guides.cible, s.guides.apercu ?? s.partie.etat) : null;
    const [l, h] = b ? [Math.max(0.5, b.x1 - b.x0), Math.max(0.5, b.y1 - b.y0)] : [1.5, 1.5];
    return [1.05, 1.5, 2.2, 3.2].flatMap((k) => [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]].map(([x, y]) => ({ x: c.x + x! * l * k, y: c.y + y! * h * k })));
  }
  private places(c: Vec): Vec[] {
    const { etat } = this.s.partie;
    const m = this.main;
    const pres = (l: Vec[]): Vec[] => l.sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y));
    if (m.genre === 'ouverture') return pres(batis(etat).flatMap((b) => (b.murs ?? []).flatMap((x) => { const l = contourMur(etat, { genre: 'pan', maisonId: b.id, murId: x.id })?.points; return l && l.length > 1 ? [{ x: (l[0]!.x + l[1]!.x) / 2, y: (l[0]!.y + l[1]!.y) / 2 }] : []; }))).slice(0, 24);
    const autour = [c, ...[1, 2, 3.5, 5, 7].flatMap((r) => Array.from({ length: 8 }, (_, i) => ({ x: c.x + Math.cos((i * Math.PI) / 4) * r, y: c.y + Math.sin((i * Math.PI) / 4) * r })))];
    if (m.genre !== 'meuble') return autour;
    // Un meuble va d'abord dans une pièce : à côté de ceux qui y sont déjà, sinon n'importe où dedans.
    const dedans = etat.meubles.filter((x) => x.maisonId).map((x) => poseMonde(etat, x)).flatMap((p) => [[1.4, 0], [-1.4, 0], [0, 1.4], [0, -1.4]].map(([x, y]) => ({ x: p.x + x!, y: p.y + y! })));
    return [c, ...pres(dedans).slice(0, 24), ...autour.slice(1)];
  }
}
