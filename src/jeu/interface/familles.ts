import type { Vec } from '../../rendu/contrat';
import { contient, versMonde } from '../../modele/geometrie';
import { pieceSous } from '../../modele';
import type { Marque } from '../contrat';
import type { Action } from './actions';
import {
  type TriParcelle, type VueFamille, familleEn, gens, installerFamille, lireFamilles, logerFamille, maisonsDesFamilles, maisonsVides, prixDeMaison, refusLogement, refuserFamille, trierParcelle,
} from './lectures';
import type { GesteOutil } from './outils/types';
import type { Session } from './session';

/** Doigt et souris : à combien de pixels, et de mètres au moins, une personne répond. */
const [PRES, PORTEE] = [0.7, 20];
type Facon = 'loue' | 'vendue' | 'maison';
export interface TraceParcelle { id: string; facon: Facon; tri: TriParcelle | null; maisonId: string | null }

/**
 * Les familles, sur la carte : la petite carte de l'une d'elles, le tracé de sa parcelle, et la caméra qui en suit un membre. Aucune règle ici : tout
 * vient de la simulation, et rien ne leur donne d'ordre. Sans élément de page.
 */
export class Familles {
  /** La petite carte ouverte ; `details` : ses membres, son caractère, ses goûts. */
  carte: { id: string; details: boolean } | null = null;
  trace: TraceParcelle | null = null;
  /** Le membre que la caméra suit. */
  suivi: string | null = null;
  /** Demandes pour lesquelles on a déjà ralenti le temps. */
  private readonly ralenties = new Set<string>();
  private attente = 0;

  constructor(private readonly s: Session) {}

  private get etat() {
    return this.s.partie.etat;
  }
  /** Y a-t-il des familles à montrer dans ce pays ? */
  private get la(): boolean {
    return !!this.etat.simulation?.familles?.familles.length;
  }
  lire(id = this.carte?.id ?? this.trace?.id): VueFamille | null {
    return lireFamilles(this.etat)?.familles.find((f) => f.id === id) ?? null;
  }

  // ───────────── La petite carte ─────────────

  /** La famille sous ce doigt : quelqu'un, ou sa terre. Un toit fermé cache qui est dessous. */
  sous(p: Vec): string | null {
    if (!this.la) return null;
    const ouverts = this.s.toitsOuverts();
    const portee = Math.max(PRES, this.s.camera.metres(PORTEE));
    const qui = gens(this.etat).filter((g) => g.famille && !g.abri && !(g.lieu === 'dedans' && !ouverts.includes(g.maisonId!)) && Math.hypot(g.x - p.x, g.y - p.y) < portee).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
    if (qui) return qui.famille!;
    return this.maisonSous(p) ? null : (familleEn(this.etat, p.x, p.y)?.id ?? null);
  }
  /** La maison d'une famille à cet endroit, une fois couverte : son toit s'ouvre comme un autre. */
  maisonSous(p: Vec): string | null {
    if (!this.la) return null;
    return maisonsDesFamilles(this.etat).find((h) => h.pieces.some((q) => contient(q.contour.map((c) => versMonde(h, c)), p)))?.id ?? null;
  }
  ouvrir(id: string, details = false): void {
    if (!this.lire(id)) return;
    this.suivi = null;
    this.carte = { id, details };
    this.s.tiroir = null;
    this.s.roulette.fermer();
    this.s.version++;
  }
  fermer(): void {
    if (!this.carte) return;
    this.carte = null;
    this.s.version++;
  }
  refuser(): void {
    const { carte } = this;
    if (!carte) return;
    this.s.nouvelleAction();
    if (this.s.recolte.appliquer(refuserFamille(this.etat, carte.id))) this.fermer();
  }
  /** La caméra suit le père, puis chacun à son tour ; toucher la carte l'arrête. */
  suivre(): void {
    const f = this.lire();
    if (!f) return;
    const i = f.membres.findIndex((m) => m.id === this.suivi);
    const m = f.membres[(i + 1) % f.membres.length]!;
    this.fermer();
    this.suivi = m.id;
    this.s.nouvelleAction();
    this.s.avis(`Tu suis ${m.nom}. Touche la carte pour t’arrêter.`);
  }
  lacher(): void {
    this.suivi = null;
  }

  // ───────────── Lui donner une terre ─────────────

  /** « Choisir où » : on trace, le temps attend. */
  choisirOu(): void {
    const { carte, s } = this;
    if (!carte) return;
    const f = this.lire();
    this.carte = null;
    if (!f) return void s.version++;
    s.nouvelleAction();
    s.changerOutil('regarder');
    s.partie.suspendre();
    this.trace = { id: f.id, facon: 'loue', tri: null, maisonId: null };
    s.camera.recadrerTerrain();
    s.version++;
  }
  changerFacon(facon: Facon): void {
    if (!this.trace) return;
    this.trace = { ...this.trace, facon, ...(facon === 'maison' && { tri: null }), ...(this.trace.facon === 'maison' && facon !== 'maison' && { maisonId: null }) };
    if (facon === 'maison' && !maisonsVides(this.etat).length) this.s.avis('Tu n’as pas de maison vide : il en faut une couverte, avec une porte, où personne ne dort.', 'limite', true);
    this.s.version++;
  }
  annulerTrace(): void {
    if (!this.trace) return;
    this.trace = null;
    this.s.partie.reprendre();
    this.s.version++;
  }
  /** « Donner ». */
  donner(): void {
    const { trace: t, s } = this;
    if (!t) return;
    s.nouvelleAction();
    if (t.facon === 'maison' ? !t.maisonId : !t.tri) return s.avis(t.facon === 'maison' ? 'Touche une de tes maisons vides.' : 'Trace d’abord leur terre avec le doigt.', 'limite');
    const r = t.facon === 'maison' ? logerFamille(this.etat, t.id, t.maisonId!) : installerFamille(this.etat, t.id, t.facon, t.tri!.parcelle);
    if (!s.recolte.appliquer(r)) return;
    s.vibrer(12);
    this.annulerTrace();
  }
  /** Un simple toucher : une parcelle toute faite, de la surface qu'ils demandent, autour du doigt ; ou la maison touchée. */
  toucher(ecran: Vec): void {
    const { trace: t, s } = this;
    const f = this.lire();
    if (!t || !f) return;
    const p = s.camera.versMonde(ecran);
    if (t.facon === 'maison') {
      const id = pieceSous(this.etat, p)?.maison.id ?? null;
      const refus = refusLogement(this.etat, id ?? '');
      if (refus) s.avis(refus, 'limite', true);
      this.trace = { ...t, maisonId: refus ? null : id };
      return void s.version++;
    }
    const l = Math.ceil(Math.sqrt(f.surface));
    const h = Math.ceil(f.surface / l);
    this.tracer({ x: Math.round(p.x - l / 2), y: Math.round(p.y - h / 2) }, { x: Math.round(p.x - l / 2) + l, y: Math.round(p.y - h / 2) + h });
  }
  private tracer(a: Vec, b: Vec): void {
    const { trace: t } = this;
    if (!t) return;
    const [x0, y0] = [Math.floor(Math.min(a.x, b.x)), Math.floor(Math.min(a.y, b.y))];
    const parcelle = { x: x0, y: y0, l: Math.max(1, Math.ceil(Math.max(a.x, b.x)) - x0), h: Math.max(1, Math.ceil(Math.max(a.y, b.y)) - y0) };
    const v = t.tri?.parcelle;
    if (v && v.x === parcelle.x && v.y === parcelle.y && v.l === parcelle.l && v.h === parcelle.h) return;
    this.trace = { ...t, tri: trierParcelle(this.etat, t.id, parcelle) };
    this.s.version++;
  }
  /** Le doigt glisse : un rectangle, d'un coin à l'autre ; le bandeau dit à mesure ce qui ne va pas. Null : la carte bouge. */
  saisir(depart: Vec, ici: Vec): GesteOutil | null {
    if (!this.trace || this.trace.facon === 'maison') return null;
    const { s } = this;
    const a = s.camera.versMonde(depart);
    const avant = this.trace;
    const bouger = (p: Vec): void => this.tracer(a, s.camera.versMonde(p));
    bouger(ici);
    return { defile: true, auDeuxieme: 'annuler', bouger, finir: () => { if (this.trace?.tri?.raison) s.vibrer(22); }, annuler: () => { if (this.trace) this.trace = avant; } };
  }
  /** Les boutons du bas pendant qu'on trace (maquette b16). */
  actions(): Action[] {
    const t = this.trace!;
    const facon = (id: Facon, libelle: string, icone: Action['icone']): Action => ({ id: `facon-${id}`, libelle, icone, actif: t.facon === id, faire: () => this.changerFacon(id) });
    return [facon('loue', 'Louer', 'agrandir'), facon('vendue', 'Vendre', 'commerce'), facon('maison', 'Maison vide', 'maison'), { id: 'donner', libelle: 'Donner', icone: 'valider', principal: true, commande: 'valider', faire: () => this.donner() }];
  }
  /** Le bandeau du haut : pour qui, combien, près de quoi, à quel prix. */
  consigne(): { texte: string; refus: boolean } {
    const t = this.trace!;
    const f = this.lire();
    if (!f) return { texte: '', refus: false };
    if (t.facon === 'maison') return t.maisonId ? { texte: `Pour les ${f.nom} : cette maison. Loyer de ${f.loyer} pièces par an, quand tu seras paysan libre.`, refus: false } : { texte: `Pour les ${f.nom} : touche une de tes maisons vides.`, refus: false };
    if (!t.tri) return { texte: `Trace la terre des ${f.nom} : ils voudraient ${f.surface} m².`, refus: false };
    const { surface, raison, eau, prix, peutAcheter, loyer } = t.tri;
    if (raison) return { texte: `Pour les ${f.nom} : ${surface} m². ${raison}`, refus: true };
    if (t.facon === 'vendue') return { texte: `Pour les ${f.nom} : ${surface} m², ${eau}. ${prix} pièces, une fois.${peutAcheter ? '' : ` Ils n’en ont que ${f.bourse}.`}`, refus: !peutAcheter };
    return { texte: `Pour les ${f.nom} : ${surface} m², ${eau}. ${loyer} pièces par an, quand tu seras paysan libre.`, refus: false };
  }
  marques(): Marque[] {
    const t = this.trace;
    if (!t) return [];
    const rect = (x: number, y: number, l: number, h: number): Vec[] => [{ x, y }, { x: x + l, y }, { x: x + l, y: y + h }, { x, y: y + h }];
    const maisons = new Set(t.facon === 'maison' ? maisonsVides(this.etat).map((m) => m.maisonId) : []);
    const res: Marque[] = this.etat.maisons.filter((m) => maisons.has(m.id)).flatMap((m) => m.pieces.map((p): Marque => ({ style: m.id === t.maisonId ? 'selection' : 'fantome', points: p.contour.map((c) => versMonde(m, c)), ferme: true })));
    if (t.tri) {
      const p = t.tri.parcelle;
      res.push({ style: t.tri.valide ? 'selection' : 'erreur', points: rect(p.x, p.y, p.l, p.h), ferme: true, texte: `${t.tri.surface} m²` });
      // Là où ça coince, une case à la fois ; au-delà, le rouge du contour suffit.
      for (const c of t.tri.refusees.slice(0, 24)) res.push({ style: 'erreur', points: rect(c.x + 0.1, c.y + 0.1, 0.8, 0.8), ferme: true });
    }
    return res;
  }

  /** À chaque image. */
  avancer(dt: number): void {
    const { s } = this;
    if (this.suivi) {
      const g = gens(this.etat).find((x) => x.id === this.suivi);
      if (!g || !s.visite) this.suivi = null;
      else {
        const q = s.camera.versEcran(g);
        const z = s.camera.zone;
        const [dx, dy] = [(z.x0 + z.x1) / 2 - q.x, (z.y0 + z.y1) / 2 - q.y];
        // En douceur, et sans bouger pour un demi-pixel.
        if (Math.abs(dx) + Math.abs(dy) > 0.5) { const k = 1 - Math.exp(-dt * 5); s.camera.deplacer(dx * k, dy * k); }
        // Son toit se rouvre quand il rentre : on le suit partout.
        if (g.lieu === 'dedans' && g.maisonId && !s.toits.has(g.maisonId)) s.basculerToitDe(g.maisonId);
      }
    }
    if ((this.attente -= dt) > 0 || !this.la) return;
    this.attente = 0.4;
    // La famille n'est plus là : sa carte se ferme, son tracé s'arrête.
    if (this.carte && !this.lire(this.carte.id)) this.fermer();
    if (this.trace && !this.lire(this.trace.id)) this.annulerTrace();
    // Quelqu'un vient d'arriver : à ×5, le temps repasse à ×1 (décision du créateur).
    for (const f of this.etat.simulation!.familles!.familles) if (!this.ralenties.has(f.id) && ((f.etape === 'arrive' && this.etat.simulation!.pas >= f.trajet!.fin - 2) || (f.etape === 'attend' && this.etat.simulation!.pas - f.depuis < 120))) {
      this.ralenties.add(f.id);
      if (this.etat.horloge.vitesse === 5) s.partie.reglerVitesse(1);
    }
  }
  /** Prix d'une maison à toi, pour qui voudrait l'acheter. */
  prixMaison(): number | null {
    return this.trace?.maisonId ? prixDeMaison(this.etat, this.trace.maisonId) : null;
  }
}
