import { ficheExterieur } from '../../../donnees/exterieur';
import {
  type Chaine, type OutilChaine, type PieceSansEntree, type ResultatChaine, type ResultatDetaille, type TraitAimante, avancerChaine, batiDe, contourMur, creerTraceObjet, mursSous, nouvelleChaine, piecesSansEntree, porteUnTexte, poserOuverture, segmentsMur, viserChaine,
} from '../../../modele';
import { etageDe, vueDuNiveau } from '../../../modele/etages-maison';
import { nombreHalles } from '../selection';
import { distance, projeter } from '../../../modele/geometrie';
import type { Vec } from '../../../rendu/contrat';
import type { EtatJeu } from '../../contrat';
import { ponter, surCreuse } from '../creux';
import { solPossible } from '../plancher';
import type { Session } from '../session';
import { avisDuTrait, direPris } from './brosse';
import { Suivi, largeurDoigt } from './suivi';
import type { GesteOutil, Main } from './types';

/**
 * Tracer de coin en coin, en chaîne : murs, murets, clôtures, haies et chemins peints. Un toucher pose un coin. Glisser vise un mur, qui se
 * pose en levant le doigt ; pour une clôture, une haie ou un sol, glisser dessine à main levée. À la souris, le trait suit le pointeur et chaque clic pose un coin. Aucun élément de page ici : `calque.ts` dessine.
 */

/**
 * Portées du doigt et de la souris (px), et la plus grande distance qu'elles valent sur le terrain (m) : de près, c'est le doigt qui
 * compte ; de loin, vingt pixels feraient deux mètres, et un tracé se collerait à un mur que le joueur voulait longer.
 */
interface Portee { doigt: number; souris: number; max: number }
/** Près du premier coin, le toucher ferme ; près d'un coin ou d'un mur déjà là, il s'y accroche. */
const FERMER: Portee = { doigt: 26, souris: 14, max: 1.5 };
const COIN: Portee = { doigt: 20, souris: 10, max: 0.45 };
const MUR: Portee = { doigt: 20, souris: 10, max: 0.35 };
/** Retoucher le coin où l'on est arrête la chaîne. */
const FINIR: Portee = { doigt: 18, souris: 9, max: 1 };
/** En visant au doigt, le point se tient au-dessus de lui (px) : le pouce ne le cache pas. */
const HAUTEUR = 56;
/** Un tracé à main levée parti aussi près du dernier coin le prolonge. */
const REPRENDRE: Portee = { doigt: 44, souris: 44, max: 1.5 };
/** Un glissement plus court (m) n'était qu'un toucher qui tremble. */
const TREMBLE = 0.4;

export type MainChaine = Extract<Main, { genre: 'mur' | 'trace' | 'sol' }>;
export const enChaine = (m: Main | null): m is MainChaine => m?.genre === 'mur' || m?.genre === 'trace' || m?.genre === 'sol';

/** Ce que donnerait un coin posé ici. */
export interface Visee {
  depuis: Vec | null;
  trait: TraitAimante;
  r: ResultatChaine;
}
/** Un coin posé. `pas` : il a changé la partie ; le premier coin d'une chaîne, non. */
interface Entree {
  avant: Chaine;
  apres: Chaine;
  pas: boolean;
}

const VIDE: Chaine = nouvelleChaine({ genre: 'mur' });
const nombreSalles = (etat: EtatJeu, id: string | undefined): number => (id && batiDe(etat, id)?.salles?.filter((x) => !x.cour).length) || 0;

export class Traceur {
  chaine: Chaine = VIDE;
  visee: Visee | null = null;
  /** Pièces où l'on ne peut pas entrer : on propose une porte, une pièce à la fois. */
  questions: PieceSansEntree[] = [];
  /** Maison que la dernière chaîne vient de fermer ou d'agrandir : son prix reste affiché jusqu'au tracé suivant. */
  fermee: string | null = null;
  /** Augmente quand le dessin doit être refait. */
  version = 0;
  private poses: Entree[] = [];
  private defaits: Entree[] = [];
  private accroche = '';
  private bute = false;
  /** La visée vient de la souris qui passe : elle s'efface avec elle. */
  private survolee = false;

  constructor(private readonly s: Session) {}

  get peutAnnuler(): boolean {
    return this.poses.length > 0;
  }
  get peutRefaire(): boolean {
    return this.defaits.length > 0;
  }
  /** Coins posés dans la chaîne en cours. */
  get coins(): number {
    return this.chaine.points.length;
  }

  /** Un autre outil est pris, ou celui-ci est lâché : on repart de rien. */
  recommencer(m: Main | null): void {
    this.chaine = enChaine(m) ? nouvelleChaine(this.outil(m)) : VIDE;
    this.poses = [];
    this.defaits = [];
    this.questions = [];
    this.fermee = null;
    this.oublierVisee();
    this.version++;
  }
  /** Le matériau et la hauteur du moment : on peut en changer en cours de route. */
  private outil(m: MainChaine): OutilChaine {
    if (m.genre === 'trace') return { genre: 'trace', type: m.type, modele: m.modele };
    if (m.genre === 'sol') return { genre: 'sol', sol: this.s.brosse.sol, largeur: this.s.brosse.largeur };
    const sol = this.s.solTrace;
    return { genre: 'mur', options: { ...this.s.materiaux, ...(sol && { sol }), ...(this.s.hauteur && { genre: this.s.hauteur }) } };
  }
  /** La chaîne en cours, avec les réglages du moment. */
  private courante(): Chaine {
    const { main } = this.s;
    return enChaine(main) ? { ...this.chaine, outil: this.outil(main) } : this.chaine;
  }

  // ───────────────────────────── Viser ─────────────────────────────

  private get appareil(): 'doigt' | 'souris' {
    return this.s.souris ? 'souris' : 'doigt';
  }
  /** Cette portée, sur le terrain (m), au zoom du moment. */
  private portee(p: Portee): number {
    return Math.min(p.max, this.s.camera.metres(p[this.appareil]));
  }
  /** Un doigt n'est pas précis au centimètre : on le ramène sur le premier coin, un coin ou un mur tout proche. */
  private rapprocher(chaine: Chaine, p: Vec): Vec {
    const { s } = this;
    const { points } = chaine;
    const premier = points[0];
    if (premier && points.length > 2 && distance(p, premier) <= this.portee(FERMER)) return { ...premier };
    // Un chemin longe les murs ou s'arrête devant : il ne monte pas dessus.
    if (!s.aimant || chaine.outil.genre === 'sol') return p;
    const { etat } = s.partie;
    const dernier = points[points.length - 1];
    // À l'étage, les murs du dessous attirent aussi : on bâtit sur eux.
    const { niveau } = s.partie;
    const sous = niveau > 0 ? [0, 1, 2].filter((n) => n < niveau).reverse().map((n) => vueDuNiveau(s.partie.reel, n)) : [];
    for (const vu of [etat, ...sous]) for (const t of mursSous(vu, p, { tolerance: this.portee(COIN) })) {
      if (t.genre !== 'coin' && t.genre !== 'pan') continue;
      const c = contourMur(vu, t)?.points;
      const q = c && (c.length > 1 ? projeter(p, c[0]!, c[1]!).point : c[0]!);
      if (q && distance(p, q) > this.portee(t.genre === 'coin' ? COIN : MUR)) continue;
      // Le mur d'où l'on part n'attire pas celui qui le quitte.
      if (!q || (dernier && (distance(q, dernier) < TREMBLE || (c.length > 1 && projeter(dernier, c[0]!, c[1]!).d < 0.05)))) continue;
      return q;
    }
    return p;
  }
  private viser(chaine: Chaine, p: Vec): Visee {
    const { s } = this;
    const { etat } = s.partie;
    const trait = viserChaine(etat, chaine, this.rapprocher(chaine, p), { ...s.optionsAimant(), doigt: largeurDoigt(s) });
    return { depuis: chaine.points[chaine.points.length - 1] ?? null, trait, r: avancerChaine(etat, chaine, trait.point) };
  }
  /** Montre ce que donnerait ce coin. `geste` : le doigt est posé, l'aperçu complet suit. */
  private montrer(v: Visee, geste: boolean): void {
    const { s } = this;
    const { etat } = s.partie;
    this.visee = v;
    this.survolee = !geste;
    this.version++;
    const { r } = v;
    // Une forme qui se ferme montre déjà sa maison ; le reste se voit sur le calque.
    const apercu = r.ok && r.etat !== etat && s.main?.genre !== 'sol' && (r.etat.maisons !== etat.maisons || (geste && r.etat.traces !== etat.traces)) ? r.etat : undefined;
    if (geste || apercu || s.guides.apercu) s.guides = { marques: [], cible: null, ...(apercu && { apercu }) };
    if (!geste) return;
    const accroche = v.trait.aimants.filter((a) => a.sens && a.sens !== 'longueur').map((a) => a.sens! + (a.points.length === 1 ? `${a.points[0]!.x.toFixed(2)},${a.points[0]!.y.toFixed(2)}` : '')).join();
    if (accroche && accroche !== this.accroche && r.ok) s.vibrer(8);
    this.accroche = accroche;
    if (!r.ok) {
      if (v.trait.longueur < TREMBLE) return;
      if (!this.bute) s.vibrer(22);
      s.avis(r.raison, 'limite');
    }
    this.bute = !r.ok;
  }
  oublierVisee(): void {
    this.accroche = '';
    this.bute = false;
    if (!this.visee) return;
    this.visee = null;
    this.version++;
    this.s.guides = { marques: [] };
  }

  /** La souris passe ici (px), ou s'en va. */
  survoler(ecran: Vec | null): void {
    if (!ecran || this.questions.length || (this.s.main?.genre === 'sol' && this.s.brosse.mode !== 'peindre')) return this.survolee ? this.oublierVisee() : undefined;
    this.montrer(this.viser(this.courante(), this.s.camera.versMonde(ecran)), false);
  }

  /** Un refus n'est plus montré en rouge une fois sa phrase partie. */
  suivre(): void {
    if (this.visee && !this.survolee && !this.s.geste && !this.s.message) this.oublierVisee();
  }

  // ───────────────────────────── Poser ─────────────────────────────

  toucher(ecran: Vec): void {
    const { s } = this;
    if (s.tiroir) s.ouvrir(null);
    this.questions = [];
    const p = s.camera.versMonde(ecran);
    const dernier = this.chaine.points[this.coins - 1];
    if (dernier && distance(dernier, p) <= this.portee(FINIR)) return void this.terminer();
    this.poser(this.viser(this.courante(), p));
  }

  /** Commence la chaîne à ce coin déjà bâti. */
  partirDe(p: Vec): void {
    const r = avancerChaine(this.s.partie.etat, this.courante(), p);
    if (r.ok) this.poser({ depuis: null, trait: { point: p, aimants: [], ferme: false, longueur: 0 }, r });
  }

  /** Doigt qui glisse : il vise. Sans coin posé, son départ en est un : un seul geste trace alors tout un mur. */
  geste(depart: Vec): GesteOutil {
    const { s } = this;
    if (s.main?.genre === 'trace') return this.mainLevee(s.main, depart);
    if (s.tiroir) s.ouvrir(null);
    this.questions = [];
    const depuisRien = this.coins ? null : this.viser(this.courante(), s.camera.versMonde(depart));
    const chaine = depuisRien?.r.ok ? depuisRien.r.chaine : this.courante();
    let monte = 0;
    let lieu = depart;
    let vue: Visee | null = null;
    return {
      auDeuxieme: 'annuler',
      defile: true,
      bouger: (doigt) => {
        if (!s.souris) monte = Math.max(monte, Math.min(HAUTEUR, Math.hypot(doigt.x - depart.x, doigt.y - depart.y)));
        // Tout en bas de l'écran, il redescend vers le doigt : sinon le bord de la carte serait hors de portée.
        const leve = Math.min(monte, Math.max(0, s.camera.hauteur - doigt.y));
        lieu = { x: doigt.x, y: Math.max(Math.min(doigt.y, s.camera.zone.y0 + 12), doigt.y - leve) };
        vue = this.viser(chaine, s.camera.versMonde(lieu));
        this.montrer(vue, true);
      },
      finir: () => {
        const v = vue;
        this.oublierVisee();
        if (depuisRien) this.poser(depuisRien);
        if (v && !(depuisRien && v.trait.longueur < TREMBLE)) this.poser(v);
      },
      annuler: () => this.oublierVisee(),
      lieu: () => lieu,
    };
  }

  /**
   * Clôture ou haie : le doigt qui glisse sans se lever dessine à main levée. Parti du dernier coin, il prolonge le tracé ; parti
   * d'ailleurs, il en commence un autre. La chaîne reste ouverte au bout : les touchers suivants continuent en ligne droite.
   */
  private mainLevee(m: Extract<Main, { genre: 'trace' }>, depart: Vec): GesteOutil {
    const { s } = this;
    if (s.tiroir) s.ouvrir(null);
    const p0 = s.camera.versMonde(depart);
    const fin = this.chaine.points[this.coins - 1];
    const suite = !!fin && distance(fin, p0) <= this.portee(REPRENDRE);
    if (this.coins && !suite) this.terminer();
    s.selection.choisir(null);
    const chaine = this.courante();
    const base = s.partie.etat;
    const points: Vec[] = [suite ? fin! : p0];
    const suivi = new Suivi(s, base, (doigt) => {
      const p = s.camera.versMonde(doigt);
      if (distance(p, points[points.length - 1]!) > 0.04) points.push(p);
      const r = creerTraceObjet(base, { type: m.type, modele: m.modele, points });
      const court = !r.ok && points.length < 12 && distance(p, points[0]!) < 0.8;
      return { r, discret: court, marques: [{ style: r.ok || court ? 'fantome' : 'erreur', points: [...points] }] };
    }, { creation: true });
    return {
      auDeuxieme: 'annuler', defile: true,
      bouger: (doigt) => suivi.bouger(doigt),
      annuler: () => suivi.annuler(),
      finir: () => {
        suivi.annuler();
        // Un toucher qui tremble pose un coin, comme un toucher.
        const [a, b] = [points[0]!, points[points.length - 1]!];
        if (distance(a, b) < TREMBLE && points.every((p) => distance(p, a) < TREMBLE)) {
          if (suite) this.terminer();
          else this.poser(this.viser(this.courante(), a));
          return;
        }
        this.poserCourbe(m, chaine, points);
      },
    };
  }
  private poserCourbe(m: Extract<Main, { genre: 'trace' }>, chaine: Chaine, points: readonly Vec[]): void {
    const { s } = this;
    const base = s.partie.etat;
    const seule = creerTraceObjet(base, { type: m.type, modele: m.modele, points });
    if (!seule.ok) {
      s.avis(seule.raison, 'limite');
      return s.vibrer(22);
    }
    const neuve = seule.etat.traces[seule.etat.traces.length - 1]!;
    let etat = seule.etat;
    let apres: Chaine = { ...chaine, points: [...neuve.trace], traceId: neuve.id };
    let ferme = neuve.ferme;
    // Dans la suite d'un tracé, la courbe s'y ajoute point par point : tout reste d'un seul tenant.
    if (chaine.traceId !== undefined) {
      let c = chaine;
      let e = base;
      for (const [i, p] of neuve.trace.slice(1).entries()) {
        const premier = c.points[0]!;
        const but = i === neuve.trace.length - 2 && distance(p, premier) <= this.portee(FERMER) ? premier : p;
        const r = avancerChaine(e, c, but);
        // Deux points trop serrés n'en font qu'un ; tout autre refus laisse la courbe à part.
        if (!r.ok) {
          if (distance(p, c.points[c.points.length - 1]!) < TREMBLE + 0.01) continue;
          e = base;
          break;
        }
        [e, c, ferme] = [r.etat, r.chaine, r.finie];
      }
      if (e !== base) [etat, apres] = [e, c];
    }
    const texte = porteUnTexte(etat, { genre: 'trace', traceId: apres.traceId! });
    const finie = ferme || texte;
    const suivante = finie ? nouvelleChaine(chaine.outil) : apres;
    const pas = s.partie.valider(etat, base);
    this.poses.push({ avant: this.chaine, apres: suivante, pas });
    this.defaits = [];
    this.chaine = suivante;
    this.version++;
    s.version++;
    s.vibrer(8);
    if (seule.avis) s.avis(seule.avis);
    if (finie) this.finTrace(apres);
  }

  private poser(v: Visee): void {
    const { s } = this;
    const avant = s.partie.etat;
    const m = s.main;
    // Un chemin par-dessus un canal : son pont d'abord, puis le sol.
    const pont = m?.genre === 'sol' && v.depuis && v.r.ok ? ponter(avant, v.depuis, v.trait.point, s.brosse.sol, s.brosse.largeur) : null;
    let r = !pont ? v.r : pont.ok ? avancerChaine(pont.etat, this.chaine, v.trait.point) : pont;
    const non = r.ok && m?.genre === 'mur' ? surCreuse(avant, r.etat) : null;
    if (non) r = { ok: false, ...non };
    if (r.ok && r.etat !== avant) { const e = s.surLePlancher(r); if (!e.ok) r = e; }
    if (r !== v.r) v = { ...v, r };
    this.oublierVisee();
    if (!r.ok) {
      // Le trait refusé reste en rouge le temps de lire pourquoi.
      this.visee = v;
      this.survolee = false;
      this.version++;
      s.avis(r.raison, 'limite');
      return s.vibrer(22);
    }
    const apres = r.finie ? nouvelleChaine(r.chaine.outil) : r.chaine;
    const pas = r.etat !== avant && s.partie.valider(r.finie && 'maisonId' in r && r.maisonId ? this.avecSol(avant, r.etat, r.maisonId) : r.etat);
    this.poses.push({ avant: this.chaine, apres, pas });
    this.defaits = [];
    this.chaine = apres;
    this.version++;
    s.vibrer(8);
    s.version++;
    if (!pas) return s.selection.choisir(null);
    if ('maisonId' in r) {
      this.fermee = r.finie && r.maisonId ? r.maisonId : null;
      this.questions = this.aDemander(r.sansEntree ?? []);
      const [a, b] = [nombreSalles(avant, r.maisonId), nombreSalles(s.partie.etat, r.maisonId)];
      const neuve = !avant.maisons.some((m) => m.id === r.maisonId);
      const halles = nombreHalles(s.partie.etat, r.maisonId) - nombreHalles(avant, r.maisonId);
      const forme = s.partie.niveau < 0 && neuve ? 'La zone est choisie : on creuse, puis viennent les murs et le plancher.' : s.partie.niveau && neuve ? (s.partie.reel.maisons.some((h) => etageDe(h, s.partie.niveau)?.commence && etageDe(h, s.partie.niveau)!.pieces.length) ? 'Le grenier doit tenir dessus : agrandis encore ces murs.' : 'L’étage est fermé : son toit se refait.') : halles > 0 ? (neuve ? 'Ta halle est couverte.' : 'Cet abri est couvert.') : neuve ? (s.vit ? 'Ta maison est tracée : touche Bâtir pour la commander.' : 'Ta maison est fermée : son toit est posé.') : 'Une pièce de plus.';
      s.avis(r.avis ?? (b > a ? forme : r.finie && v.trait.ferme && s.hauteur === 'muret' ? 'Ton enclos est fermé.' : ''));
      this.montrerQuestion();
      return;
    }
    if (pas && s.main?.genre === 'sol' && v.depuis) s.brosse.montrerFini(avant, s.partie.etat, [v.depuis, v.trait.point]);
    s.avis(avisDuTrait(r, avant));
    if (s.main?.genre === 'sol') direPris(s);
    if (r.finie) this.finTrace(r.chaine);
  }

  /** Une maison neuve, plus grande que le plancher de la caravane, reçoit un sol que l'on peut avoir. */
  private avecSol(avant: EtatJeu, etat: EtatJeu, maisonId: string): EtatJeu {
    const m = etat.maisons.find((x) => x.id === maisonId);
    if (!m || !this.s.vit || avant.maisons.some((x) => x.id === maisonId)) return etat;
    const neuve = solPossible(etat, m, !this.s.materiaux.sol);
    return neuve === m ? etat : { ...etat, maisons: etat.maisons.map((x) => (x === m ? neuve : x)) };
  }

  /** Une clôture finie reste choisie ; une banderole attend son texte ; la suivante change de modèle. */
  private finTrace(c: Chaine): void {
    const { s } = this;
    const { main } = s;
    if (main?.genre !== 'trace' || c.traceId === undefined) return;
    const cible = { genre: 'trace', traceId: c.traceId } as const;
    if (porteUnTexte(s.partie.etat, cible)) return s.ecrire(cible);
    s.selection.choisir(cible);
    if (!main.fixe) s.main = { ...main, modele: (main.modele + 1) % Math.max(1, ficheExterieur(main.type)?.modeles.length ?? 1) };
  }

  /** « Terminer » : oublie la chaîne, ce qui est tracé reste. Faux s'il n'y en avait pas. */
  terminer(): boolean {
    this.oublierVisee();
    if (!this.coins) return false;
    const finie = this.chaine;
    this.chaine = nouvelleChaine(finie.outil);
    this.version++;
    this.s.version++;
    this.finTrace(finie);
    return true;
  }

  // ───────────────────────────── Annuler, refaire ─────────────────────────────

  /** Recule d'un coin. Faux s'il n'en reste aucun de cet outil : l'annulation ordinaire prend le relais. */
  annuler(): boolean {
    this.oublierVisee();
    this.questions = [];
    this.s.selection.choisir(null);
    const e = this.poses.pop();
    if (!e) {
      this.defaits = [];
      this.chaine = nouvelleChaine(this.chaine.outil);
      this.version++;
      return false;
    }
    if (e.pas) this.s.partie.annuler();
    this.defaits.push(e);
    this.chaine = e.avant;
    this.version++;
    return true;
  }
  refaire(): boolean {
    this.oublierVisee();
    this.questions = [];
    const e = this.defaits.pop();
    if (!e) return false;
    if (e.pas) this.s.partie.refaire();
    this.poses.push(e);
    this.chaine = e.apres;
    this.version++;
    return true;
  }
  /** Un changement fait par un bouton pendant qu'on trace (la porte proposée), ou un sol peint à main levée, compte aussi dans la suite. */
  noter(): void {
    if (!enChaine(this.s.main)) return;
    this.poses.push({ avant: this.chaine, apres: this.chaine, pas: true });
    this.defaits = [];
  }

  // ───────────────────────────── « Ajouter une porte ici ? » ─────────────────────────────

  private montrerQuestion(): void {
    const { s } = this;
    const p = this.placeDePorte();
    this.version++;
    if (p) s.camera.montrer({ x0: p.x - 1, y0: p.y - 1, x1: p.x + 1, y1: p.y + 1 });
  }
  /** Milieu de la porte proposée. */
  placeDePorte(): Vec | null {
    const d = this.questions[0]?.proposition;
    const m = d && batiDe(this.s.partie.etat, d.maisonId);
    const mur = m?.murs?.find((x) => x.id === d!.murId);
    if (!d || !m || !mur) return null;
    const [a, b] = [mur.a, mur.b].map((c) => contourMur(this.s.partie.etat, { genre: 'coin', maisonId: m.id, coinId: c })!.points[0]!) as [Vec, Vec];
    return { x: a.x + (b.x - a.x) * d.ou, y: a.y + (b.y - a.y) * d.ou };
  }
  /** Une commande vient de fermer une pièce sans porte, ou de lui ôter la sienne : on propose d'en ajouter une. */
  demander(resultat: ResultatDetaille): void {
    const r = resultat as ResultatDetaille & { sansEntree?: PieceSansEntree[] };
    this.questions = this.aDemander(r.sansEntree ?? []);
    if (this.questions.length) this.montrerQuestion();
  }
  /** Là-haut, on entre par l'escalier : on ne propose qu'une porte entre deux pièces, jamais une qui donne dans le vide. */
  private aDemander(l: readonly PieceSansEntree[]): PieceSansEntree[] {
    const { etat, niveau } = this.s.partie;
    return l.filter(({ proposition: d }) => !!d && (!niveau || segmentsMur(batiDe(etat, d.maisonId)!).some((x) => x.murId === d.murId && x.type === 'cloison')));
  }
  oublierQuestions(): void {
    if (!this.questions.length) return;
    this.questions = [];
    this.version++;
  }
  /** La partie a changé : une question dont la pièce ou le mur n'est plus là s'efface. */
  revoir(): void {
    const { etat } = this.s.partie;
    if (this.questions.some((q) => !piecesSansEntree(etat, q.maisonId).some((x) => x.pieceId === q.pieceId))) this.oublierQuestions();
  }
  repondre(oui: boolean): void {
    const { s } = this;
    const [q, ...reste] = this.questions;
    this.questions = reste;
    this.version++;
    s.version++;
    if (!q?.proposition || !oui) return this.montrerQuestion();
    if (s.appliquer(poserOuverture(s.partie.etat, { ...q.proposition, style: s.styles.porte }), false)) this.noter();
    // Une porte dans une cloison règle parfois deux pièces d'un coup ; les autres se redemandent avec une place à jour.
    this.questions = this.aDemander(piecesSansEntree(s.partie.etat, q.maisonId)).filter((x) => reste.some((y) => y.pieceId === x.pieceId));
    this.montrerQuestion();
  }
}
