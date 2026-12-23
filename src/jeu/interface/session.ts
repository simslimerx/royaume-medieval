import { type ResultatDetaille, changerTexte, contourCible, contourMaison, maisonDe, quoiSous } from '../../modele';
import type { Vec } from '../../rendu/contrat';
import { type Boite, boite } from '../../rendu/formes';
import type { Affichage, Cible, EtatJeu, Marque } from '../contrat';
import { CameraJeu } from './camera';
import type { DeuxDoigts, EcouteurGestes } from './gestes';
import { Partie } from './magasin';
import { batir } from './outils/batir';
import { deplacer } from './outils/deplacer';
import { jardin } from './outils/jardin';
import { meubler } from './outils/meubler';
import { attraper, prises, tirer } from './outils/poignees';
import { gestePoser, toucherAvec } from './outils/poser';
import { regarder } from './outils/regarder';
import { RotationDeux } from './outils/tourner';
import type { GesteOutil, Main, NomOutil, Outil } from './outils/types';
import { type Choisie, Selection, enChoisie, maisonDeCible, seTourne } from './selection';

export type NomTiroir = 'meubles' | 'jardin' | 'sol' | 'mur' | 'toit' | 'ouverture' | 'teinte' | 'menu' | 'plans';

export interface Guides {
  marques: readonly Marque[];
  /** État provisoire montré pendant un geste. */
  apercu?: EtatJeu;
  /** Chose entourée pendant le geste ; absente : la sélection ; null : rien. */
  cible?: Cible | null;
}

export interface Avis {
  texte: string;
  ton: 'info' | 'limite';
  /** Secondes restantes. */
  reste: number;
}

const OUTILS: Record<NomOutil, Outil> = { regarder, batir, meubler, jardin };
/** Une pancarte en cours d'écriture. Le texte n'est enregistré qu'à la validation : un seul pas. */
export interface Ecriture {
  cible: Choisie;
  base: EtatJeu;
  retenu: EtatJeu | null;
}

/** Le doigt à moins de 40 px du bord de la zone libre fait défiler la carte. */
const BORD = 40;
const DUREE_REBOND = 0.3;

/**
 * Le chef de l'interface, sans aucun élément de page : reçoit les gestes, les confie à l'outil en cours,
 * et dit au moteur quoi afficher. Les barres et tiroirs lisent son état et appellent ses commandes.
 */
export class Session implements EcouteurGestes {
  outil: NomOutil = 'regarder';
  /** Bâtir : glisser trace une pièce ; sinon, glisser sur le vide déplace la carte. */
  tracer = true;
  /** Bâtir : on bouge et on tourne la maison d'un bloc. */
  maisonEntiere = false;
  main: Main | null = null;
  tiroir: NomTiroir | null = null;
  aimant = true;
  /** Derniers matériaux choisis : les prochaines pièces les reprennent. */
  materiaux: { sol?: string; mur?: string; toit?: string } = {};
  readonly selection = new Selection();
  readonly camera: CameraJeu;
  guides: Guides = { marques: [] };
  message: Avis | null = null;
  vibrer: (ms: number) => void = () => {};
  /** Augmente quand un bouton ou un tiroir doit être revu. */
  version = 0;
  geste: GesteOutil | null = null;
  ecriture: Ecriture | null = null;
  private doigt: Vec = { x: 0, y: 0 };
  private carteAuDoigt = false;
  /** Un objet tiré d'un tiroir ne compte qu'une fois arrivé sur la carte. */
  private surCarte = false;
  /** Le défilement au bord attend que le doigt soit d'abord passé au large du bord. */
  private auLarge = false;
  private deuxDoigts: { mode: 'attente' | 'carte'; facteur: number; centre: Vec } | { mode: 'tourner'; r: RotationDeux } | null = null;
  private dernierDeux: 'carte' | 'tourner' = 'carte';
  private longue: Choisie | null = null;
  private rebond = 0;
  private memoMarques: { cle: string; apercu: EtatJeu; marques: readonly Marque[] } | null = null;

  constructor(readonly partie: Partie = new Partie()) {
    this.camera = new CameraJeu(partie.etat.terrain);
    partie.ecouter(() => {
      this.selection.revalider(partie.etat);
      this.version++;
    });
  }

  // ───────────────────────────── Commandes des boutons ─────────────────────────────

  changerOutil(o: NomOutil): void {
    this.finirEcriture(true);
    this.arreterGeste();
    this.outil = o;
    this.main = null;
    this.maisonEntiere = false;
    this.tracer = true;
    this.tiroir = o === 'meubler' ? 'meubles' : o === 'jardin' ? 'jardin' : null;
    const c = this.selection.cible;
    const garder = !!c && (o === 'regarder' ? c.genre !== 'ouverture' : o === 'batir' ? 'maisonId' in c : o === 'meubler' ? c.genre === 'meuble' : c.genre === 'exterieur' || c.genre === 'trace');
    if (!garder) this.selection.choisir(null);
    else if (o === 'batir' && c.genre === 'maison') {
      // Une maison d'une seule pièce : ses poignées sont tout de suite là.
      const m = maisonDe(this.partie.etat, c.maisonId)!;
      this.selection.choisir(m.pieces.length === 1 ? { genre: 'piece', maisonId: m.id, pieceId: m.pieces[0]!.id } : null);
    } else if (o === 'regarder' && c.genre === 'piece') this.selection.choisir({ genre: 'maison', maisonId: c.maisonId });
    this.version++;
  }
  passerEnMaison(): void {
    this.outil = 'batir';
    this.maisonEntiere = true;
    this.version++;
  }
  prendre(m: Main | null): void {
    this.main = m;
    if (m) this.selection.choisir(null);
    this.version++;
  }
  ouvrir(t: NomTiroir | null): void {
    this.tiroir = t;
    this.version++;
  }
  /** Montre la chose choisie au-dessus du tiroir ; appelé quand la place des barres et du tiroir est connue. */
  montrerSelection(): void {
    const maison = this.tiroir === 'toit' ? maisonDeCible(this.partie.etat, this.selection.cible) : null;
    const b = this.boiteDe(maison ? { genre: 'maison', maisonId: maison } : this.selection.cible);
    if (b) this.camera.montrer(b);
  }

  /** Applique le résultat d'une commande de bouton : un pas d'annulation, une phrase si besoin. */
  appliquer(r: ResultatDetaille, choisir = true): boolean {
    if (!r.ok) {
      this.avis(r.raison, 'limite');
      this.vibrer(22);
      return false;
    }
    this.partie.valider(r.etat);
    if (choisir) this.selection.choisir(r.cible ?? null);
    this.selection.revalider(this.partie.etat);
    if (r.avis) this.avis(r.avis, r.bloque ? 'limite' : 'info');
    this.rebondir();
    this.version++;
    return true;
  }
  // ───────────────────────────── Écrire sur une pancarte ─────────────────────────────

  ecrire(cible: Choisie): void {
    this.arreterGeste();
    this.main = null;
    this.tiroir = null;
    this.selection.choisir(cible);
    this.ecriture = { cible, base: this.partie.etat, retenu: null };
    this.guides = { marques: [], cible: null };
    this.version++;
  }
  /** Le texte change sous les yeux du joueur ; la partie, elle, attend la validation. */
  apercuTexte(texte: string): void {
    const e = this.ecriture;
    if (!e) return;
    const r = changerTexte(e.base, e.cible, texte);
    if (!r.ok) return this.avis(r.raison, 'limite');
    if (r.avis) this.avis(r.avis, 'limite');
    e.retenu = r.etat;
    // Pas de contour pendant l'écriture : il barrerait la bulle, qui est l'aperçu.
    this.guides = { marques: [], cible: null, ...(r.etat !== e.base && { apercu: r.etat }) };
  }
  finirEcriture(garder: boolean): void {
    const e = this.ecriture;
    if (!e) return;
    this.ecriture = null;
    this.guides = { marques: [] };
    if (garder && e.retenu && e.retenu !== e.base) this.partie.valider(e.retenu);
    this.version++;
  }

  annuler(): void {
    this.finirEcriture(false);
    this.arreterGeste();
    this.partie.annuler();
  }
  refaire(): void {
    this.finirEcriture(false);
    this.arreterGeste();
    this.partie.refaire();
  }

  avis(texte: string, ton: Avis['ton'] = 'info'): void {
    if (texte) this.message = { texte, ton, reste: Math.min(6, 2 + texte.length * 0.035) };
  }
  rebondir(): void {
    this.rebond = DUREE_REBOND;
  }

  optionsAimant(): { aimant: boolean; distance: number } {
    return { aimant: this.aimant, distance: Math.min(0.35, this.camera.metres(14)) };
  }

  // ───────────────────────────── Gestes ─────────────────────────────

  toucher(ecran: Vec, { double }: { double: boolean }): void {
    this.version++;
    // Pendant l'écriture, la carte ne sert qu'à valider.
    if (this.ecriture) return this.finirEcriture(true);
    if (this.main) {
      if (toucherAvec(this, this.main, ecran)) return;
      this.main = null;
    }
    const p = this.camera.versMonde(ecran);
    if (double) {
      const [c] = quoiSous(this.partie.etat, p, { tolerance: this.camera.metres(22) });
      if (!c) return this.camera.recadrerTerrain();
      const maison = maisonDeCible(this.partie.etat, c);
      if (maison && this.outil === 'regarder') {
        this.selection.choisir({ genre: 'maison', maisonId: maison });
        return this.camera.recadrer(this.boiteDe(this.selection.cible)!, { marge: 0.9 });
      }
    }
    // Toucher la carte referme le tiroir ; l'outil peut en rouvrir un.
    this.tiroir = null;
    OUTILS[this.outil].toucher(this, ecran);
  }

  /** Doigt maintenu : prend la chose qui est dessous, quel que soit l'outil. */
  toucherLong(ecran: Vec): void {
    if (this.main || this.ecriture) return;
    const [c] = quoiSous(this.partie.etat, this.camera.versMonde(ecran), {
      tolerance: this.camera.metres(20), genres: ['meuble', 'exterieur', 'trace', 'ouverture', 'piece', 'maison'], toitsOuverts: this.toitsOuverts(), preferer: this.selection.cible,
    });
    if (!c) return;
    const choisie = enChoisie(c);
    this.longue = choisie.genre === 'piece' && (this.outil !== 'batir' || this.maisonEntiere) ? { genre: 'maison', maisonId: choisie.maisonId } : choisie;
    this.selection.choisir(this.longue);
    this.vibrer(12);
    this.rebondir();
    this.version++;
  }

  glisserDebut(depart: Vec, p: Vec, { long, suite }: { long: boolean; suite: boolean }): void {
    this.doigt = p;
    this.geste = null;
    this.carteAuDoigt = false;
    this.surCarte = this.dansZone(depart);
    this.auLarge = this.dansZone(depart, BORD);
    if (this.ecriture) return;
    if (suite) {
      this.carteAuDoigt = this.dernierDeux === 'carte';
      return;
    }
    if (long && this.longue) this.geste = deplacer(this, this.longue, depart);
    else if (this.main) this.geste = gestePoser(this, this.main, depart);
    else {
      const prise = attraper(this, depart);
      this.geste = prise ? tirer(this, prise, depart) : OUTILS[this.outil].saisir(this, depart);
    }
    this.longue = null;
    this.carteAuDoigt = !this.geste;
    if (this.carteAuDoigt) this.doigt = depart;
    this.version++;
  }
  glisser(p: Vec): void {
    if (this.carteAuDoigt) this.camera.deplacer(p.x - this.doigt.x, p.y - this.doigt.y);
    this.doigt = p;
    this.surCarte ||= this.dansZone(p);
    this.auLarge ||= this.dansZone(p, BORD);
    if (this.surCarte) this.geste?.bouger(p);
  }
  private dansZone(p: Vec, retrait = 0): boolean {
    const z = this.camera.zone;
    return p.x >= z.x0 + retrait && p.x <= z.x1 - retrait && p.y >= z.y0 + retrait && p.y <= z.y1 - retrait;
  }
  glisserFin(): void {
    const { geste } = this;
    this.geste = null;
    this.carteAuDoigt = false;
    // Lâché sur le tiroir ou une barre après en être sorti : le joueur renonce.
    if (this.main && geste && !this.dansZone(this.doigt)) geste.annuler();
    else geste?.finir();
    if (geste) this.version++;
  }
  glisserCoupe(cause: 'deuxieme' | 'systeme'): void {
    const { geste } = this;
    this.geste = null;
    this.carteAuDoigt = false;
    if (!geste) return;
    if (cause === 'deuxieme' && geste.auDeuxieme === 'annuler') geste.annuler();
    else geste.finir();
    this.version++;
  }
  /** Termine proprement ce qui est en cours avant une commande venue d'ailleurs. */
  arreterGeste(): void {
    this.glisserCoupe('systeme');
    this.deuxFin();
  }

  deuxDebut(centre: Vec): void {
    this.longue = null;
    if (this.ecriture) return;
    this.deuxDoigts = { mode: this.peutTourner() ? 'attente' : 'carte', facteur: 1, centre };
  }

  /**
   * Avec une chose choisie, un mouvement de rotation la fait tourner. Des doigts qui s'écartent ou glissent
   * ensemble sans tourner n'ont pas de sens pour elle : ils zooment et déplacent la carte, comme d'habitude.
   */
  deux(g: DeuxDoigts): void {
    let d = this.deuxDoigts;
    if (!d) return;
    if (d.mode === 'attente') {
      d.facteur *= g.facteur;
      const [tourne, ecarte, glisse] = [Math.abs(g.angle), Math.abs(Math.log(d.facteur)), Math.hypot(g.centre.x - d.centre.x, g.centre.y - d.centre.y)];
      if (tourne > 0.07 && tourne > ecarte * 0.6) this.deuxDoigts = d = { mode: 'tourner', r: new RotationDeux(this, this.selection.cible!) };
      else if (ecarte > 0.13 || glisse > 24) {
        this.camera.pincer(d.centre, g.avant, d.facteur / g.facteur);
        this.deuxDoigts = d = { ...d, mode: 'carte' };
      } else return;
    }
    if (d.mode === 'tourner') d.r.tourner(g.angle, g.centre);
    else this.camera.pincer(g.avant, g.centre, g.facteur);
  }
  deuxFin(): void {
    const d = this.deuxDoigts;
    if (!d) return;
    this.deuxDoigts = null;
    this.dernierDeux = d.mode === 'tourner' ? 'tourner' : 'carte';
    if (d.mode === 'tourner') d.r.finir();
    this.version++;
  }
  private peutTourner(): boolean {
    const c = this.selection.cible;
    if (this.main || !seTourne(this.partie.etat, c)) return false;
    // Chose sortie de l'écran : on ne la tournerait pas sans le voir.
    const b = this.boiteDe(c);
    const z = this.camera.zone;
    if (!b) return false;
    const [p, q] = [this.camera.versEcran({ x: b.x0, y: b.y0 }), this.camera.versEcran({ x: b.x1, y: b.y1 })];
    return q.x > z.x0 && p.x < z.x1 && q.y > z.y0 && p.y < z.y1;
  }

  // ───────────────────────────── À chaque image ─────────────────────────────

  /** Fait avancer le temps, les animations et le défilement au bord. */
  avancer(dt: number): void {
    this.partie.avancer(dt);
    this.camera.avancer(dt);
    this.rebond = Math.max(0, this.rebond - dt);
    if (this.message && (this.message.reste -= dt) <= 0) this.message = null;
    if (this.geste?.defile && this.auLarge) this.defiler(dt);
  }
  private defiler(dt: number): void {
    const z = this.camera.zone;
    const pousse = (v: number, bas: number, haut: number): number => (v < bas + BORD ? Math.min(1, (bas + BORD - v) / BORD) : v > haut - BORD ? -Math.min(1, (v - haut + BORD) / BORD) : 0);
    const [dx, dy] = [pousse(this.doigt.x, z.x0, z.x1), pousse(this.doigt.y, z.y0, z.y1)];
    if (!dx && !dy) return;
    const { cx, cy } = this.camera.vue;
    this.camera.deplacer(dx * 320 * dt, dy * 320 * dt);
    if (cx !== this.camera.vue.cx || cy !== this.camera.vue.cy) this.geste?.bouger(this.doigt);
  }

  /** Maisons dont on voit l'intérieur. */
  toitsOuverts(): string[] {
    const etat = this.guides.apercu ?? this.partie.etat;
    const toit = this.tiroir === 'toit' || (this.main?.genre === 'materiau' && this.main.source === 'toit');
    if (toit) return [];
    if (this.outil === 'batir' || this.outil === 'meubler') return etat.maisons.map((m) => m.id);
    const m = maisonDeCible(etat, this.guides.cible ?? this.selection.cible);
    return m ? [m] : [];
  }

  /** `etiquettes` : option du moteur, pour voir la bulle qu'on écrit à tous les zooms. */
  affichage(): Affichage & { etiquettes?: 'toujours' } {
    const { apercu } = this.guides;
    const grille = this.outil === 'batir' || (!!this.geste && !this.carteAuDoigt);
    return { grille, toitsOuverts: this.toitsOuverts(), marques: this.marques(), ...(this.ecriture && { etiquettes: 'toujours' }), ...(apercu && { apercu: { ...apercu, horloge: this.partie.etat.horloge } }) };
  }

  private marques(): readonly Marque[] {
    const etat = this.guides.apercu ?? this.partie.etat;
    const { vue } = this.camera;
    const cle = [this.partie.version, this.selection.version, this.version, vue.echelle, vue.cx, vue.cy, this.rebond, this.outil].join();
    if (this.memoMarques?.cle === cle && !this.guides.marques.length && !this.guides.apercu) return this.memoMarques.marques;
    const marques = this.composer(etat);
    this.memoMarques = { cle, apercu: etat, marques };
    return marques;
  }

  private composer(etat: EtatJeu): Marque[] {
    const res: Marque[] = [];
    const enGeste = this.guides.cible !== undefined || this.guides.marques.length > 0;
    const cible = this.guides.cible !== undefined ? this.guides.cible : this.selection.cible;
    if (cible) {
      const c = enChoisie(cible);
      for (const points of this.contours(etat, c)) res.push({ style: 'selection', points: this.rebondi(points), ferme: true });
      if (!enGeste) {
        const partie = this.selection.partie;
        if (partie?.genre === 'mur') res.push({ style: 'selection', points: contourCible(etat, partie)?.points ?? [] });
        for (const q of prises(this, etat, c)) {
          if (q.genre === 'rotation') res.push({ style: 'aimant', points: [this.pied(etat, c, q.point), q.point] });
          const active = !!partie && 'cible' in q && q.genre === partie.genre && (q.cible.genre === 'sommet' ? partie.genre === 'sommet' && q.cible.index === partie.index : partie.genre === 'mur' && q.cible.cote === partie.cote);
          res.push({ style: active ? 'poigneeActive' : 'poignee', points: [q.point] });
        }
      }
    }
    if (this.main?.genre === 'coin') {
      for (const m of etat.maisons) for (const p of m.pieces) for (let index = 0; index < p.contour.length; index++) {
        const c = contourCible(etat, { genre: 'sommet', maisonId: m.id, pieceId: p.id, index });
        if (c) res.push({ style: 'poignee', points: c.points });
      }
    }
    res.push(...this.guides.marques);
    return res;
  }

  private contours(etat: EtatJeu, c: Choisie): Vec[][] {
    const m = c.genre === 'maison' ? maisonDe(etat, c.maisonId) : null;
    return m ? contourMaison(m) : [contourCible(etat, c)?.points ?? []].filter((k) => k.length > 1);
  }
  /** Petit rebond du contour à la pose : il part un peu plus grand et se serre. */
  private rebondi(points: Vec[]): Vec[] {
    if (!this.rebond || !points.length) return points;
    const t = 1 - this.rebond / DUREE_REBOND;
    const ecart = this.camera.metres(16) * (1 - t) * Math.cos(t * 7);
    const b = boite(points);
    const c = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 };
    return points.map((p) => {
      const l = Math.hypot(p.x - c.x, p.y - c.y) || 1;
      return { x: p.x + ((p.x - c.x) / l) * ecart, y: p.y + ((p.y - c.y) / l) * ecart };
    });
  }
  /** Où la tige de la poignée ronde touche la chose. */
  private pied(etat: EtatJeu, c: Choisie, tete: Vec): Vec {
    const b = this.boiteDe(c, etat)!;
    return { x: tete.x, y: tete.y < b.y0 ? b.y0 : b.y1 };
  }

  boiteDe(c: Cible | null, etat = this.partie.etat): Boite | null {
    const points = c && contourCible(etat, c)?.points;
    return points?.length ? boite(points) : null;
  }
}
