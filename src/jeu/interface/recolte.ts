import { ficheExterieur } from '../../donnees/exterieur';
import type { IdRessource } from '../../donnees/ressources';
import { quantiteEnClair } from '../../economie';
import { type Case, contourCible, contourNature, natureSous, quoiSous, sauvageDe } from '../../modele';
import type { Vec } from '../../rendu/contrat';
import { type ActionRecolte, type CibleRecolte, type ResultatTache, ID_JOUEUR, RAISONS_PROMENADE, actionsSur, alertes, annulerTache, avisJoueur, designer, designerZone, gens, ordonner, ouvrageDuJoueur, recolteActive, soucheSous, tachesMarquees } from '../../simulation';
import type { EtatJeu } from '../contrat';
import { direNature } from './nature';
import type { Session } from './session';

/**
 * Récolter, vu de l'interface : en Agir on touche un arbre, un rocher, un buisson ou une souche, une petite carte dit ce
 * qu'on peut en faire. Tout le reste (y aller, travailler, rapporter, reprendre) appartient à la simulation. Rien ici ne s'annule
 * avec le bouton Annuler : un ordre s'arrête depuis la même carte.
 */

/** Écart entre deux relectures de l'état (s). */
const LIRE = 0.5;
/** Une même phrase ne revient pas avant ce délai (s). */
const REDIRE = 300;
/** Doigt autour d'une souche ou d'un arbre planté (px). */
const PORTEE = 12;
const PAUSE = 'Le temps est en pause : relance-le pour que le travail avance.';

export interface LigneRecolte {
  id: ActionRecolte['id'];
  /** « Ramasser des branches ». */
  nom: string;
  /** Le mot du bouton : « Ramasser », ou « Arrêter ». */
  bouton: string;
  /** Ce que cela donne et le temps que cela prend, ce qui l'empêche, ou où il en est. */
  detail: string;
  donne?: IdRessource;
  sorte: 'proposee' | 'refusee' | 'demandee';
  /** 0..1, une fois demandée. */
  avancement?: number;
}
export interface CarteRecolte {
  titre: string;
  lignes: LigneRecolte[];
  note?: string;
}

const duree = (h: number): string => (h < 0.75 ? 'moins d’une heure' : `${Math.max(1, Math.round(h))} h de travail`);
const memeChose = (a: CibleRecolte | null, b: CibleRecolte | null): boolean => JSON.stringify(a) === JSON.stringify(b);

export class Recolte {
  /** Ce que montre la petite carte ; ne compte que si son tiroir est ouvert. */
  private cible: CibleRecolte | null = null;
  /** Travaux demandés, à marquer sur la carte. */
  travaux: readonly { x: number; y: number; part: number }[] = [];
  /** Il a besoin de quelque chose : un signe au-dessus de lui. */
  besoin = false;
  private attente = 0;
  private montre = '';
  private heure = 0;
  private readonly dites = new Map<string, number>();

  constructor(private readonly s: Session) {}

  private get etat(): EtatJeu {
    return this.s.partie.etat;
  }
  get active(): boolean {
    return recolteActive(this.etat);
  }
  get ouverte(): CibleRecolte | null {
    return this.s.tiroir === 'recolte' ? this.cible : null;
  }

  /** Ce qu'on peut récolter à cet endroit, ou null. */
  sous(p: Vec, portee: number): CibleRecolte | null {
    if (!this.active) return null;
    const { etat, s } = this;
    const permis = (c: CibleRecolte): CibleRecolte | null => (actionsSur(etat, c).length ? c : null);
    const souche = soucheSous(etat, p, s.camera.metres(PORTEE));
    const [n] = natureSous(etat, p, { tolerance: s.camera.metres(portee) });
    // Une souche peut se trouver sous les feuilles d'un voisin : le pied de l'arbre passe d'abord, puis la souche, puis les feuilles.
    const pied = n?.genre === 'sauvage' ? sauvageDe(etat, n.sauvageId) : null;
    if (souche && !(pied && Math.hypot(pied.x - p.x, pied.y - p.y) < 0.6)) return { marqueId: souche };
    if (n) return n.genre === 'sauvage' ? permis({ sauvageId: n.sauvageId }) : null;
    const [c] = quoiSous(etat, p, { tolerance: s.camera.metres(PORTEE / 2), genres: ['exterieur'] });
    return c?.genre === 'exterieur' ? permis({ exterieurId: c.exterieurId }) : null;
  }
  ouvrir(c: CibleRecolte): void {
    this.cible = c;
    this.montre = '';
    this.s.ouvrir('recolte');
  }

  private actions(): ActionRecolte[] {
    return this.cible ? actionsSur(this.etat, this.cible) : [];
  }
  private titre(c: CibleRecolte): string {
    if ('marqueId' in c) return 'Souche';
    if ('sauvageId' in c) return direNature(this.etat, { genre: 'sauvage', sauvageId: c.sauvageId })?.titre ?? '';
    return ficheExterieur(this.etat.exterieurs.find((x) => x.id === c.exterieurId)?.type ?? '')?.nom ?? 'Arbre';
  }
  /** Ce que montre la petite carte ; null si la chose n'est plus là. */
  lire(): CarteRecolte | null {
    const { cible, etat } = this;
    const actions = this.actions();
    if (!cible || !actions.length) return null;
    const lui = ouvrageDuJoueur(etat);
    const sur = gens(etat).find((g) => g.id === ID_JOUEUR);
    const lignes = actions.map((a): LigneRecolte => {
      const [mot] = a.nom.split(' ') as [string];
      const donne = a.donne[0]?.[0] ?? ('ressource' in a.demande ? a.demande.ressource : undefined);
      const commun = { id: a.id, nom: a.nom, ...(donne && { donne }) };
      if (a.tacheId === undefined) {
        const gain = a.donne.map(([r, q]) => quantiteEnClair(r, q)).join(', ');
        return a.possible
          ? { ...commun, bouton: mot, sorte: 'proposee', detail: gain ? `Donne ${gain} · ${duree(a.heures)}` : duree(a.heures).replace(/^m/, 'M') }
          : { ...commun, bouton: mot, sorte: 'refusee', detail: a.raison ?? '' };
      }
      const fait = a.avancement ?? 0;
      const pourcent = `${Math.floor(fait * 100 + 1e-6)} % fait`;
      const enCours = lui?.tacheId === a.tacheId;
      const detail = !a.possible && a.raison ? a.raison : enCours && sur?.pose === 'travaille' ? pourcent : enCours ? (fait ? `En route, ${pourcent}` : 'Il y va') : fait ? `${pourcent}, il y reviendra` : 'À faire ensuite';
      return { ...commun, bouton: 'Arrêter', sorte: 'demandee', detail, avancement: fait };
    });
    return { titre: this.titre(cible), lignes, ...(!etat.horloge.vitesse && lignes.some((l) => l.sorte !== 'refusee') && { note: PAUSE }) };
  }

  /** Le bouton d'une ligne : demande ce travail, ou l'arrête. */
  faire(id: ActionRecolte['id']): void {
    const a = this.actions().find((x) => x.id === id);
    if (!a) return;
    this.s.nouvelleAction();
    this.appliquer(a.tacheId === undefined ? ordonner(this.etat, ID_JOUEUR, a.demande) : annulerTache(this.etat, a.tacheId));
  }
  /** Un seul buisson, depuis l'onglet Terrain. */
  marquerBuisson(sauvageId: string): void {
    if (this.appliquer(designer(this.etat, { genre: 'debroussailler', sauvageId }))) this.s.avis('Ton personnage ira le couper.');
  }
  /** Toute une zone peinte ; vrai si elle contient au moins un buisson. */
  marquerBuissons(cases: Iterable<Case>): boolean {
    const r = designerZone(this.etat, 'debroussailler', cases);
    if (!this.appliquer(r)) return false;
    const n = r.nombre ?? 1;
    this.s.avis(n > 1 ? `Ton personnage ira couper ces ${n} buissons.` : 'Ton personnage ira couper ce buisson.');
    return true;
  }
  private appliquer(r: ResultatTache): r is Extract<ResultatTache, { ok: true }> {
    if (!r.ok) {
      this.s.avis(r.raison, 'limite', true);
      return false;
    }
    this.s.partie.vivre(r.etat);
    if (r.avis) this.s.avis(r.avis, 'info', true);
    this.attente = 0;
    this.s.version++;
    return true;
  }

  /** Contour de la chose dont la carte est ouverte. */
  contour(): Vec[] | null {
    const c = this.ouverte;
    if (!c) return null;
    if ('sauvageId' in c) return contourNature(this.etat, { genre: 'sauvage', sauvageId: c.sauvageId })?.points ?? null;
    if ('exterieurId' in c) return contourCible(this.etat, { genre: 'exterieur', exterieurId: c.exterieurId })?.points ?? null;
    const m = this.etat.simulation?.marques.find((x) => x.id === c.marqueId);
    return m ? Array.from({ length: 24 }, (_, i) => ({ x: m.x + Math.cos((i * Math.PI) / 12) * (m.rayon + 0.15), y: m.y + Math.sin((i * Math.PI) / 12) * (m.rayon + 0.15) })) : null;
  }

  /** À chaque image ; ne relit l'état que deux fois par seconde. */
  suivre(dt: number): void {
    this.heure += dt;
    if ((this.attente -= dt) > 0 || !this.active) return;
    this.attente = LIRE;
    const { s, etat } = this;
    const travaux = tachesMarquees(etat).map((t) => ({ x: t.tache.x, y: t.tache.y, part: Math.round(t.avancement * 60) / 60 }));
    if (JSON.stringify(travaux) !== JSON.stringify(this.travaux)) this.travaux = travaux;
    const inquiets = alertes(etat).filter((a) => a.niveau !== 'info');
    this.besoin = inquiets.some((a) => a.personneId === ID_JOUEUR);
    if (s.visite && !s.message && !s.ecriture) {
      // Un ordre impossible, ou un trajet quand il est enfermé, se dit déjà par le personnage (`promeneur.ts`).
      const parle = avisJoueur(etat)?.phrase === RAISONS_PROMENADE.enferme;
      const a = inquiets.find((x) => !x.id.startsWith('ordre:') && !(parle && x.id.startsWith('enferme:')) && this.heure - (this.dites.get(x.phrase) ?? -Infinity) > REDIRE);
      if (a) {
        this.dites.set(a.phrase, this.heure);
        s.avis(a.phrase, 'info', true);
      }
    }
    if (!this.ouverte) return;
    const vue = this.lire();
    // L'arbre est tombé, le buisson est coupé : il n'y a plus rien à montrer.
    if (!vue) return s.ouvrir(null);
    const cle = JSON.stringify(vue);
    if (cle === this.montre) return;
    this.montre = cle;
    s.version++;
  }
}
