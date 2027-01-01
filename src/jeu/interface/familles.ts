import { nombre } from '../../economie';
import { direCout, fautDemander } from './demander';
import type { QuestionCarte } from './questionCarte';
import { bijouADemander, questionBijou } from './rangeeBijoux';
import { type IdBijou, type VueBijou, lireBijoux } from './lectures';
import type { Vec } from '../../rendu/contrat';
import { contient, versMonde } from '../../modele/geometrie';
import { pieceSous } from '../../modele';
import { casesDes } from '../../modele/masque';
import type { Marque, ZonePeinte } from '../contrat';
import { COULEURS_TERRES } from './dictee';
import type { Action } from './actions';
import { COMMUN, LOUER, VENDRE } from './construire/sections';
import {
  type ResultatTache, type TriParcelle, type TriZone, type VueFamille, type VueLaissee, cleDeLeurMaison, creerZoneCommune, donnerVivres, familleEn, gens, installerFamille, laisseeEn, lireCommuns, lireFamilles, lireLaissees, logerFamille, maisonsDesFamilles, maisonsVides, peutSeNommer, racheterMaison, refusLogement,
  refuserAide, offrirCadeau, refuserFamille, renvoyerFamille, repondreBras, repondreEmprunt, reparerLeurToit, trierParcelle, trierZone, venteMaison, aPayer, accepterFamille, lesZones, racheterTerre, type OffreDeZone, changerLoyer, offreProposee,
} from './lectures';
import type { GesteOutil } from './outils/types';
import type { Session } from './session';

/** Doigt et souris : à combien de pixels, et de mètres au moins, une personne répond. */
const [PRES, PORTEE] = [0.7, 20];
const enPieces = (n: number): string => `${nombre(n)} pièce${n > 1 ? 's' : ''}`;
type Facon = 'loue' | 'vendue' | 'maison';
/** `vendre` : la maison touchée leur est vendue, et non louée. `zone` : on ne trace pas la terre d'une famille, mais une zone commune. */
export interface TraceParcelle { id: string; facon: Facon; tri: TriParcelle | null; maisonId: string | null; vendre?: boolean; zone?: { tri: TriZone | null } }

/**
 * Les familles, sur la carte : la petite carte de l'une d'elles, le tracé de sa parcelle, et la caméra qui en suit un membre. Aucune règle ici : tout
 * vient de la simulation, et rien ne leur donne d'ordre. Sans élément de page.
 */
export class Familles {
  /** La petite carte ouverte ; `details` : ses membres, son caractère, ses goûts. */
  carte: { id: string; details: boolean } | null = null;
  /** La question posée dans la petite carte, avant « Oui ». */
  private question: 'racheter' | 'renvoyer' | 'refuser' | 'bijou' | 'vendre' | 'terre' | 'loyer' | null = null;
  /** Celui que l'on veut offrir, tant que la question est posée. */
  private bijou: IdBijou | null = null;
  /** Ce que l'on offre pour racheter leur terre, tant que le compteur est ouvert. */
  offre: number | null = null;
  /** Le loyer que l'on va demander à ceux qui louent déjà, tant que le compteur est ouvert. */
  loyer: number | null = null;
  /** À ceux qui attendent : l'autre zone et l'autre prix que l'on va leur proposer. */
  proposition: { zoneId?: string; prix?: number } = {};
  trace: TraceParcelle | null = null;
  /** Le membre que la caméra suit. */
  suivi: string | null = null;
  /** Demandes pour lesquelles on a déjà ralenti le temps. */
  private readonly ralenties = new Set<string>();
  private attente = 0;

  /** Celui que l'on a cliqué pour ouvrir la carte ; null : leur terre, ou leur maison. */
  clique: string | null = null;

  constructor(private readonly s: Session) {}

  private get etat() {
    return this.s.partie.etat;
  }
  /** Y a-t-il des familles à montrer dans ce pays ? */
  private get la(): boolean {
    const f = this.etat.simulation?.familles;
    return !!f?.familles.length || !!f?.laissees?.length;
  }
  lire(id = this.carte?.id ?? this.trace?.id): VueFamille | null {
    return lireFamilles(this.etat)?.familles.find((f) => f.id === id) ?? null;
  }

  /** La maison laissée dont la carte est ouverte. */
  lireLaissee(id = this.carte?.id): VueLaissee | null {
    return id?.startsWith('laissee-') ? (lireLaissees(this.etat).find((l) => l.id === id) ?? null) : null;
  }

  // ───────────── La petite carte ─────────────

  /** La famille sous ce doigt : quelqu'un, ou sa terre. Un toit fermé cache qui est dessous. */
  sous(p: Vec): string | null {
    if (!this.la) return null;
    const qui = this.passantSous(p)?.famille;
    if (qui) return qui;
    const vide = laisseeEn(this.etat, p.x, p.y);
    if (vide) return vide;
    return this.maisonSous(p) ? null : (familleEn(this.etat, p.x, p.y)?.id ?? null);
  }
  /** Quelqu'un d'une famille, en personne ; pas sa terre. */
  passantSous(p: Vec): ReturnType<typeof gens>[number] | null {
    if (!this.la) return null;
    const ouverts = this.s.toitsOuverts();
    const portee = Math.max(PRES, this.s.camera.metres(PORTEE));
    return gens(this.etat).filter((g) => g.famille && !g.abri && !(g.lieu === 'dedans' && !ouverts.includes(g.maisonId!)) && Math.hypot(g.x - p.x, g.y - p.y) < portee).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0] ?? null;
  }
  /** La maison d'une famille à cet endroit, une fois couverte : son toit s'ouvre comme un autre. */
  maisonSous(p: Vec): string | null {
    if (!this.la) return null;
    return maisonsDesFamilles(this.etat).find((h) => h.pieces.some((q) => contient(q.contour.map((c) => versMonde(h, c)), p)))?.id ?? null;
  }
  /** On écrit leur nom et celui de leur maison, dans leur carte (`nomsFamille.ts`). */
  noms = false;
  private brute(id: string) { return this.etat.simulation?.familles?.familles.find((f) => f.id === id); }
  /** Le lieu où ils vivent, comme on le nomme ; null : pas encore de maison. */
  cleMaison(id: string): string | null { const f = this.brute(id); return f ? cleDeLeurMaison(f) : null; }
  /** Pas de pancarte sur leur maison, pas de « Nommer ». */
  nommable(id: string): boolean { const f = this.brute(id); return !!f && peutSeNommer(this.etat, f); }
  nommer(id: string): void { this.ouvrir(id); this.noms = this.nommable(id); }
  basculerNoms(): void { this.noms = !this.noms; this.question = null; }
  /** « Poser une pancarte », devant leur maison ; puis son petit menu s'ouvre sur le champ. */
  poserPancarte(id: string): void { const cle = this.cleMaison(id); this.fermer(); if (cle !== null) this.s.nommer.planter(cle); }

  ouvrir(id: string, details = false): void {
    if (!this.lire(id) && !this.lireLaissee(id)) return;
    this.suivi = null;
    this.question = null;
    this.offre = this.loyer = null;
    this.proposition = {};
    this.s.maFamille.fermer();
    this.carte = { id, details };
    this.noms = false;
    const qui = this.s.ancre && this.passantSous(this.s.ancre);
    this.clique = qui?.famille === id ? qui.id : null;
    this.s.tiroir = null;
    // Un seul panneau à la fois.
    this.s.fileOuverte = false;
    this.s.roulette.fermer();
    this.s.version++;
  }
  fermer(): void {
    if (!this.carte) return;
    this.carte = null;
    this.noms = false;
    this.question = null;
    this.s.version++;
  }
  /** Ils repartent pour de bon : la question d'abord. */
  refuser(): void { this.question = this.question === 'refuser' ? null : 'refuser'; }
  private faire(commande: (etat: Session['partie']['etat'], id: string) => ResultatTache): boolean {
    const { carte, s } = this;
    if (!carte) return false;
    s.nouvelleAction();
    const fait = s.recolte.appliquer(commande(this.etat, carte.id));
    if (fait) s.vibrer(12);
    return fait;
  }
  /** Leur donner huit jours de vivres ; leur dire non ; de quoi refaire leur toit. */
  donnerVivres(): void { this.faire(donnerVivres); }
  /** Ce qu'ils aiment ; et les renvoyer, une fois la question posée. */
  offrir(): void { this.faire(offrirCadeau); }
  /** Les bijoux que l'on peut leur offrir maintenant : en réserve, ni portés ni en gage ; aucun tant que le dernier cadeau est frais. */
  bijoux(): readonly VueBijou[] {
    const { carte } = this;
    const l = carte ? lireBijoux(this.etat).filter((b) => b.libres > 0) : [];
    return l.length && offrirCadeau(this.etat, carte!.id, l[0]!.ressource).ok ? l : [];
  }
  /** Offrir celui-là ; dès cent pièces, une question d'abord. */
  offrirBijou(b: VueBijou): void {
    if (bijouADemander(b)) [this.question, this.bijou] = ['bijou', b.ressource];
    else this.faire((e, id) => offrirCadeau(e, id, b.ressource));
  }
  renvoyer(): void { this.question = this.question === 'renvoyer' ? null : 'renvoyer'; }
  /** Ce que demande la carte en ce moment : les mots de la page Voisins. */
  lireQuestion(): QuestionCarte | null {
    if (this.question === 'racheter') {
      const l = this.lireLaissee();
      return l?.possible ? { titre: `Racheter la maison des ${l.de} ?`, texte: direCout(l.prix) } : null;
    }
    if (this.question === 'refuser') {
      const f = this.lire();
      return f && (f.etape === 'arrive' || f.etape === 'attend') ? { titre: `Refuser les ${f.nom} ?`, texte: f.fondateur ? `${f.fondateur} reste à ton service` : 'Ils reprennent la route aussitôt' } : null;
    }
    if (this.question === 'vendre') {
      const o = this.offreVue();
      return o ? { titre: 'Vendre cette terre ?', texte: `Pour ${enPieces(o.prix)}. S’ils acceptent, elle ne sera plus à toi` } : null;
    }
    if (this.question === 'terre') {
      const [f, prix] = [this.lire(), this.coutDuRachat()];
      return f && prix !== null ? { titre: `Offrir ${enPieces(this.offre!)} aux ${f.nom} ?`, texte: prix ? direCout(prix) : 'Tu n’as rien à payer : ils te le doivent', dit: `${direCout(prix)}. S’ils acceptent, la terre est de nouveau à toi, et ils te la louent.` } : null;
    }
    if (this.question === 'loyer') {
      const f = this.lire();
      return f?.bail && this.loyer !== null ? { titre: `Demander ${enPieces(this.loyer)} par an ?`, texte: `Si les ${f.nom} refusent, ils partent à la fin de la saison, et ton estime baisse de 9` } : null;
    }
    if (this.question === 'bijou') {
      const b = this.bijoux().find((x) => x.ressource === this.bijou);
      return b ? questionBijou(b) : null;
    }
    const f = this.question && this.carte?.details ? this.lire() : null;
    return f?.compte?.renvoyable ? { titre: 'Renvoyer cette famille ?', texte: 'Ton estime baisse de 9, et ils peuvent abîmer la maison', dit: 'Ils auront douze jours pour partir. Le village ne te le pardonnera pas de sitôt, et on en parlera au loin.' } : null;
  }
  /** « Non ». */
  renoncer(): void { this.question = null; }
  /** « Oui ». */
  repondre(): void {
    const { question } = this;
    if (!this.lireQuestion()) return;
    this.question = null;
    if (question === 'renvoyer') this.faire(renvoyerFamille);
    else if (question === 'bijou') this.faire((e, id) => offrirCadeau(e, id, this.bijou!));
    else if (question === 'vendre') { this.proposer(); }
    else if (question === 'terre') { const n = this.offre!; if (this.faire((e, id) => racheterTerre(e, id, n))) this.offre = null; }
    else if (question === 'loyer') this.poserLoyer();
    else if (this.faire(question === 'refuser' ? refuserFamille : racheterMaison)) this.fermer();
  }
  /** Ils demandent un ouvrier : le leur prêter quelques jours, ou non. */
  repondreBras(oui: boolean): void { this.faire((e) => repondreBras(e, oui)); }
  repondreEmprunt(oui: boolean): void { this.faire((e) => repondreEmprunt(e, oui)); }
  refuserAide(): void { if (this.faire(refuserAide)) this.fermer(); }
  reparerToit(): void { this.faire(reparerLeurToit); }
  /** Racheter une maison laissée ; à partir de cent pièces, une question d'abord. */
  racheter(): void {
    const l = this.lireLaissee();
    if (!l || !fautDemander({ cout: l.prix })) {
      if (this.faire(racheterMaison)) this.fermer();
    } else this.question = this.question === 'racheter' ? null : 'racheter';
  }
  private vueOffre: { cle: readonly unknown[]; r: OffreDeZone | null } | null = null;
  /** Ce qu'ils demandent, avec la zone et le prix que l'on est en train de leur proposer ; null : rien à leur proposer. */
  offreVue(): OffreDeZone | null {
    const id = this.carte?.id;
    if (id === undefined || !this.lesZonesLa) return null;
    const cle = [this.etat, id, this.proposition.zoneId, this.proposition.prix];
    if (!this.vueOffre || this.vueOffre.cle.some((x, i) => x !== cle[i])) this.vueOffre = { cle, r: offreProposee(this.etat, id, this.proposition) };
    return this.vueOffre.r;
  }
  reglerPrix(prix: number): void { this.proposition = { ...this.proposition, prix }; this.question = null; }
  /** « Autre zone » : la suivante qui peut leur aller, à son prix, montrée sur la carte. */
  autreZone(): void {
    const o = this.offreVue();
    if (!o) return;
    this.proposition = { zoneId: o.zones[(o.zones.indexOf(o.zoneId) + 1) % o.zones.length]! };
    this.question = null;
    this.voirLaZone();
  }
  private proposer(): void { const voulu = this.proposition; if (this.faire((e, id) => accepterFamille(e, id, voulu))) this.fermer(); }
  /** Ouvre ou ferme le compteur de leur loyer. */
  basculerLoyer(): void { const b = this.lire()?.bail; this.question = this.offre = null; this.loyer = this.loyer === null && b ? b.actuel : null; }
  reglerLoyer(n: number): void { this.loyer = n; this.question = null; }
  private poserLoyer(): void { const n = this.loyer!; if (this.faire((e, id) => changerLoyer(e, id, n))) this.loyer = null; }
  /** Baisser se fait tout de suite ; monter peut les faire partir : une question d'abord. */
  demanderLoyer(): void { const b = this.lire()?.bail; if (!b || this.loyer === null) return; if (this.loyer > b.actuel) this.question = 'loyer'; else this.poserLoyer(); }
  /** « Proposer » : ils prennent la zone peinte, ou s'en vont. Vendre ne se reprend pas : une question d'abord. */
  accepter(): void {
    const o = this.offreVue();
    if (!o) return;
    if (o.sorte === 'vendre') this.question = this.question === 'vendre' ? null : 'vendre';
    else this.proposer();
  }
  private vue: { zone: unknown; r: readonly ZonePeinte[] } | null = null;
  /** La zone que demande la famille dont la carte est ouverte, à peindre par-dessus la carte ; null : aucune. */
  get zoneDemandee(): readonly ZonePeinte[] | null {
    const o = this.offreVue();
    const z = o ? lesZones(this.etat)?.find((x) => x.id === o.zoneId) : undefined;
    if (!z) return null;
    if (this.vue?.zone !== z) this.vue = { zone: z, r: [{ sens: 'ajout', acceptees: [...casesDes(z.masque.lignes.entries())], refusees: [], couleur: COULEURS_TERRES[z.sorte] }] };
    return this.vue.r;
  }
  private get lesZonesLa(): boolean { return !!this.etat.simulation?.terres; }
  /** « Voir la terre » : la carte va à la zone qu'ils demandent. */
  voirLaZone(): void {
    const o = this.offreVue();
    if (!o) return;
    const r = Math.max(8, Math.sqrt(o.surface));
    this.s.camera.recadrer({ x0: o.ou.x - r, y0: o.ou.y - r, x1: o.ou.x + r, y1: o.ou.y + 2.5 * r }, { marge: 0 });
  }
  /** Ouvre ou ferme le compteur du rachat, sur le prix conseillé. */
  basculerOffre(): void { const r = this.lire()?.rachat; this.question = this.loyer = null; this.offre = this.offre === null && r ? r.conseille : null; }
  reglerOffre(n: number): void { this.offre = n; this.question = null; }
  /** Ce que l'on sortirait de sa bourse pour cette offre ; null : rien à racheter. */
  coutDuRachat(): number | null { const r = this.lire()?.rachat; return r && this.offre !== null ? aPayer(this.offre, r) : null; }
  /** « Offrir » : s'ils acceptent, ils te la louent ; toujours une question d'abord. */
  offrirPourLaTerre(): void { if (this.coutDuRachat() !== null) this.question = 'terre'; }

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
    // Là où l'on peint les zones, c'est dans Construire que cela se choisit : une famille prend une zone, plus un rectangle.
    const zones = lesZones(this.etat);
    if (zones) return s.ouvrirCase(zones.some((z) => z.sorte === 'vendre' && z.famille === undefined) && !zones.some((z) => z.sorte === 'louer' && z.famille === undefined) ? VENDRE : LOUER);
    s.nouvelleAction();
    s.changerOutil('regarder');
    s.partie.suspendre();
    this.trace = { id: f.id, facon: 'loue', tri: null, maisonId: null };
    s.camera.recadrerTerrain();
    s.version++;
  }
  /** La zone commune se trace depuis Construire : on y revient ensuite. */
  private versConstruire = false;
  /** On trace une zone dont le puits et le four serviront à tous. `retour` : revenir ensuite au tiroir de Construire. */
  tracerCommun(retour = false): void {
    const { s } = this;
    this.carte = null;
    s.nouvelleAction();
    s.changerOutil('regarder');
    s.partie.suspendre();
    this.trace = { id: '', facon: 'loue', tri: null, maisonId: null, zone: { tri: null } };
    this.versConstruire = retour;
    s.version++;
  }
  changerVente(vendre: boolean): void {
    if (!this.trace) return;
    this.trace = { ...this.trace, vendre };
    this.s.version++;
  }
  changerFacon(facon: Facon): void {
    if (!this.trace) return;
    this.trace = { ...this.trace, facon, ...(facon === 'maison' && { tri: null }), ...(this.trace.facon === 'maison' && facon !== 'maison' && { maisonId: null }) };
    if (facon === 'maison' && !maisonsVides(this.etat).length) this.s.avis('Tu n’as pas de maison vide : il en faut une couverte, avec une porte, où personne ne dort.', 'limite', true);
    this.s.version++;
  }
  /** On passe à autre chose : le tracé s'arrête, sans ramener nulle part. */
  oublierTrace(): void {
    this.versConstruire = false;
    this.annulerTrace();
  }
  annulerTrace(): void {
    if (!this.trace) return;
    const { versConstruire } = this;
    this.trace = null;
    this.versConstruire = false;
    this.s.partie.reprendre();
    if (versConstruire) this.s.ouvrirCase(COMMUN);
    this.s.version++;
  }
  /** « Donner ». */
  donner(): void {
    const { trace: t, s } = this;
    if (!t) return;
    s.nouvelleAction();
    if (t.zone) {
      if (!t.zone.tri) return s.avis('Trace d’abord la zone avec le doigt.', 'limite');
      if (!s.recolte.appliquer(creerZoneCommune(this.etat, t.zone.tri.zone))) return;
      s.vibrer(12);
      s.construire.noter(COMMUN);
      return this.annulerTrace();
    }
    if (t.facon === 'maison' ? !t.maisonId : !t.tri) return s.avis(t.facon === 'maison' ? 'Touche une de tes maisons vides.' : 'Trace d’abord leur terre avec le doigt.', 'limite');
    const r = t.facon === 'maison' ? logerFamille(this.etat, t.id, t.maisonId!, t.vendre) : installerFamille(this.etat, t.id, t.facon, t.tri!.parcelle);
    if (!s.recolte.appliquer(r)) return;
    s.vibrer(12);
    this.annulerTrace();
  }
  /** Un simple toucher : une parcelle toute faite, de la surface qu'ils demandent, autour du doigt ; ou la maison touchée. */
  toucher(ecran: Vec): void {
    const { trace: t, s } = this;
    if (t?.zone) { const p = s.camera.versMonde(ecran); const [x, y] = [Math.round(p.x), Math.round(p.y)]; return this.tracer({ x: x - 5, y: y - 4 }, { x: x + 5, y: y + 4 }); }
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
    const v = t.zone?.tri?.zone ?? t.tri?.parcelle;
    if (v && v.x === parcelle.x && v.y === parcelle.y && v.l === parcelle.l && v.h === parcelle.h) return;
    this.trace = t.zone ? { ...t, zone: { tri: trierZone(this.etat, parcelle) } } : { ...t, tri: trierParcelle(this.etat, t.id, parcelle) };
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
    return { defile: true, auDeuxieme: 'annuler', bouger, finir: () => { if (this.trace?.tri?.raison ?? this.trace?.zone?.tri?.raison) s.vibrer(22); }, annuler: () => { if (this.trace) this.trace = avant; } };
  }
  /** Les boutons du bas pendant qu'on trace (maquette b16). */
  actions(): Action[] {
    const t = this.trace!;
    const facon = (id: Facon, libelle: string, icone: Action['icone']): Action => ({ id: `facon-${id}`, libelle, icone, actif: t.facon === id, faire: () => this.changerFacon(id) });
    const donner: Action = { id: 'donner', libelle: t.zone ? 'Tracer' : 'Donner', icone: 'valider', principal: true, commande: 'valider', faire: () => this.donner() };
    if (t.zone) return [donner];
    if (t.facon === 'maison') return [
      { id: 'facon-terre', libelle: 'Une terre', icone: 'agrandir', faire: () => this.changerFacon('loue') }, { id: 'maison-louer', libelle: 'Louer', icone: 'maison', actif: !t.vendre, faire: () => this.changerVente(false) },
      { id: 'maison-vendre', libelle: 'Vendre', icone: 'commerce', actif: !!t.vendre, faire: () => this.changerVente(true) }, donner,
    ];
    return [facon('loue', 'Louer', 'agrandir'), facon('vendue', 'Vendre', 'commerce'), facon('maison', 'Maison vide', 'maison'), donner];
  }
  /** Le bandeau du haut : pour qui, combien, près de quoi, à quel prix. */
  consigne(): { texte: string; refus: boolean } {
    const t = this.trace!;
    if (t.zone) {
      const z = t.zone.tri;
      if (!z) return { texte: 'Trace une zone sur ta terre : le puits, le four et le fumoir qui s’y trouvent serviront à toutes les familles.', refus: false };
      return { texte: `Zone commune, ${z.surface} m². ${z.raison ?? (z.lieux.length ? `Pour tous : ${z.lieux.map((x) => ({ four: 'un four', moulin: 'un moulin', puits: 'un puits', fumoir: 'un fumoir' })[x.quoi]).join(', ')}.` : 'Rien ne s’y partage encore : tu pourras y bâtir un puits ou un four.')}`, refus: !!z.raison };
    }
    const f = this.lire();
    if (!f) return { texte: '', refus: false };
    const vente = t.facon === 'maison' && t.vendre && t.maisonId ? venteMaison(this.etat, t.id, t.maisonId) : null;
    if (vente) return { texte: `Pour les ${f.nom} : cette maison, ${this.prixEnClair(vente, f.bourse)}`, refus: !vente.peutAcheter };
    if (t.facon === 'maison') return t.maisonId ? { texte: `Pour les ${f.nom} : cette maison. Loyer : ${f.loyer} pièces par an. ${f.loyerDit}`, refus: false } : { texte: `Pour les ${f.nom} : touche une de tes maisons vides.`, refus: false };
    if (!t.tri) return { texte: `Trace la terre des ${f.nom} : ils voudraient ${f.surface} m².`, refus: false };
    const { surface, raison, eau, peutAcheter, loyer } = t.tri;
    if (raison) return { texte: `Pour les ${f.nom} : ${surface} m². ${raison}`, refus: true };
    if (t.facon === 'vendue') return { texte: `Pour les ${f.nom} : ${surface} m², ${eau}. ${this.prixEnClair(t.tri, f.bourse)}`, refus: !peutAcheter };
    return { texte: `Pour les ${f.nom} : ${surface} m², ${eau}. ${loyer} pièces par an. ${f.loyerDit}`, refus: false };
  }
  /** « 470 pièces : 157 tout de suite, le reste sur leur récolte, en deux ans. » */
  private prixEnClair(v: { prix: number; comptant: number; peutAcheter: boolean }, bourse: number): string {
    return `${v.prix} pièces${v.comptant < v.prix ? ` : ${v.comptant} tout de suite, le reste sur leur récolte, en deux ans.` : ', une fois.'}${v.peutAcheter ? '' : ` Ils n’en ont que ${bourse}.`}`;
  }
  marques(): Marque[] {
    const t = this.trace;
    if (!t) return [];
    const rect = (x: number, y: number, l: number, h: number): Vec[] => [{ x, y }, { x: x + l, y }, { x: x + l, y: y + h }, { x, y: y + h }];
    if (t.zone) {
      const z = t.zone.tri;
      return [...(lireCommuns(this.etat)?.zones ?? []).map((q): Marque => ({ style: 'fantome', points: rect(q.x, q.y, q.l, q.h), ferme: true })), ...(z ? [{ style: z.raison ? 'erreur' as const : 'selection' as const, points: rect(z.zone.x, z.zone.y, z.zone.l, z.zone.h), ferme: true, texte: `${z.surface} m²` }] : [])];
    }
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
    if (this.carte && !this.lire(this.carte.id) && !this.lireLaissee()) this.fermer();
    if (this.trace && !this.trace.zone && !this.lire(this.trace.id)) this.annulerTrace();
    // Quelqu'un vient d'arriver : à ×5, le temps repasse à ×1 (décision du créateur).
    for (const f of this.etat.simulation!.familles!.familles) if (!this.ralenties.has(f.id) && ((f.etape === 'arrive' && this.etat.simulation!.pas >= f.trajet!.fin - 2) || (f.etape === 'attend' && this.etat.simulation!.pas - f.depuis < 120))) {
      this.ralenties.add(f.id);
      if (this.etat.horloge.vitesse === 5) s.partie.reglerVitesse(1);
    }
  }
}
