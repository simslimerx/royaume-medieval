import type { Vec } from '../../rendu/contrat';
import { type Boite, boite } from '../../rendu/formes';
import type { EtatJeu } from '../contrat';
import { PANCARTE_SIMPLE, aPorteeDuLieu, lieuDe, lieuDeLaPancarte, lieuxPossibles, nommerLieu, nomsPerdus, pancarteDuLieu, rattacherPancarte } from './lectures';
import { boutonDuLieu, cibleDuLieu, contoursDuLieu, pres } from './lieux';
import type { Choisie } from './selection';
import type { Session } from './session';

/** Une question posée sur place, au-dessus de la barre : « Oui », ou un bouton par réponse. */
export interface QuestionLieu {
  titre: string;
  texte: string;
  /** `voix` : ce que lit un lecteur d'écran. `cle` : le lieu à entourer quand on vise ce bouton. */
  choix: readonly { mot: string; voix: string; cle?: string; faire(): void }[];
  /** « Oui » effacera un nom. */
  efface?: true;
  /** On touche à côté. */
  sinon?(): void;
}

/** Rien n'a changé dans le pays, l'heure mise à part. */
const memePays = (a: EtatJeu, b: EtatJeu): boolean => a === b || [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => k === 'horloge' || a[k as keyof EtatJeu] === b[k as keyof EtatJeu]);

/** « Le nom « La Grande Halle » sera effacé ». */
export const direPerte = (noms: readonly string[]): string => { const l = noms.map((n) => `« ${n} »`).join(' et '); return noms.length > 1 ? `Les noms ${l} seront effacés` : `Le nom ${l} sera effacé`; };

/**
 * Planter une pancarte pour un lieu, écrire son nom, et ce que l'on demande avant de l'effacer. Une partie de la session (`session.ts`), à part ; sans élément de page.
 */
export class Nommer {
  /** Le lieu pour lequel une pancarte est en main ; null : elle vient de Construire, ou l'on n'en pose pas. */
  private pour: string | null = null;
  /** On écrit le nom de ce lieu, à la place des actions de son petit menu. `depose` : sa pancarte vient d'être posée. */
  edition: { cle: string; depose: boolean } | null = null;
  question: QuestionLieu | null = null;
  /** La pancarte que l'on vient de poser depuis Construire : « Valider » donnera son texte comme nom à ce lieu. */
  private neuve: { id: string; cle: string } | null = null;
  private accepte = false;
  /** Le bouton que l'on vise dans « Cette pancarte est pour… » : son lieu s'entoure seul. */
  private vise: number | null = null;

  constructor(private readonly s: Session) {}
  private get etat(): EtatJeu {
    return this.s.partie.etat;
  }

  // ───────────── Poser ─────────────

  /** « Poser une pancarte » : la plus simple est en main, et le lieu s'entoure. */
  planter(cle: string): void {
    const l = lieuDe(this.etat, cle);
    if (!l) return;
    const { s } = this;
    s.changerOnglet('jardin');
    s.ouvrir(null);
    s.prendre({ genre: 'exterieur', type: PANCARTE_SIMPLE.type, modele: 0 });
    this.pour = cle;
    const b = boite(contoursDuLieu(this.etat, l).flat());
    if (Number.isFinite(b.x0)) s.camera.montrer(b);
  }
  /** Le lieu dont on pose la pancarte ; null si l'on a pris autre chose en main. */
  get enCours(): string | null {
    const { main } = this.s;
    return this.pour !== null && main?.genre === 'exterieur' && main.type === PANCARTE_SIMPLE.type ? this.pour : null;
  }
  /** « Terminer », sans avoir rien posé : on revient en Agir. */
  renoncer(): boolean {
    if (this.enCours === null) return false;
    this.pour = null;
    this.s.changerOutil('agir');
    return true;
  }
  /** Tout le lieu, pour le montrer. */
  cadre(cle: string): Boite | null {
    const l = lieuDe(this.etat, cle);
    const b = l && boite(contoursDuLieu(this.etat, l).flat());
    return b && Number.isFinite(b.x0) ? b : null;
  }
  consigne(): string | null {
    const l = this.enCours !== null && lieuDe(this.etat, this.enCours);
    return l ? `Pancarte en main : touche le sol ${pres(l)}.` : null;
  }
  /** Trop loin du lieu, elle ne se pose pas ; null : c'est bon, ou ce n'est pas notre affaire. */
  refus(etat: EtatJeu, type: string, p: Vec): string | null {
    const cle = this.enCours;
    const l = cle !== null && lieuDe(etat, cle);
    return !l || aPorteeDuLieu(etat, l.cle, { type, ...p }) ? null : `Trop loin : touche le sol ${pres(l)}.`;
  }
  /** Les contours à montrer : le lieu dont on pose la pancarte, ou ceux entre lesquels on choisit. */
  contours(): readonly (readonly Vec[])[] {
    const cles = this.enCours !== null ? [this.enCours] : (this.question?.choix ?? []).filter((_, i) => this.vise === null || this.vise === i).flatMap((c) => c.cle ?? []);
    return cles.flatMap((cle) => { const l = lieuDe(this.etat, cle); return l ? contoursDuLieu(this.etat, l) : []; });
  }

  // ───────────── Écrire ─────────────

  /** On veut écrire sur cette chose. Vrai : c'est une pancarte de lieu, et l'on s'en charge ; faux : le panneau d'écriture. `posee` : on vient de la poser. */
  ecrire(c: Choisie, posee: boolean): boolean {
    this.neuve = null;
    if (c.genre !== 'exterieur') return false;
    const id = c.exterieurId;
    const { pour } = this;
    this.pour = null;
    if (posee && pour !== null) {
      const r = rattacherPancarte(this.etat, id, pour);
      if (r.ok) this.s.partie.vivre(r.etat);
      this.ouvrir(pour, true);
      return true;
    }
    const plusieurs = lieuxPossibles(this.etat, id);
    if (plusieurs.length) { this.demanderLequel(id, plusieurs, posee, () => this.s.ecrirePanneau(c)); return true; }
    const cle = lieuDeLaPancarte(this.etat, id);
    if (cle === undefined) return false;
    if (!posee) { this.ouvrir(cle, false); return true; }
    this.retenir(id, cle);
    return false;
  }
  /** Posée là, elle est à ce lieu : la réponse se garde, même si une zone vient l'entourer plus tard. */
  private retenir(id: string, cle: string): void {
    const r = rattacherPancarte(this.etat, id, cle);
    if (r.ok) this.s.partie.vivre(r.etat);
    this.neuve = { id, cle };
  }
  private demanderLequel(id: string, cles: readonly string[], posee: boolean, panneau: () => void): void {
    const lieux = cles.flatMap((cle) => lieuDe(this.etat, cle) ?? []);
    this.s.main = null;
    this.question = {
      titre: 'Cette pancarte est pour…', texte: '', sinon: panneau,
      choix: lieux.map((l) => ({
        mot: boutonDuLieu(this.etat, l, lieux), voix: `Cette pancarte est pour ${boutonDuLieu(this.etat, l, lieux)}`, cle: l.cle,
        faire: () => { if (!posee) { const r = rattacherPancarte(this.etat, id, l.cle); if (r.ok) this.s.partie.vivre(r.etat); return this.ouvrir(l.cle, false); } this.retenir(id, l.cle); panneau(); },
      })),
    };
    this.s.version++;
  }
  /** Le petit menu de ce lieu, avec le champ « Son nom » à la place des actions. */
  ouvrir(cle: string, depose = false): void {
    const l = lieuDe(this.etat, cle);
    if (!l) return;
    const { s } = this;
    s.changerOutil('agir');
    // La maison d'une famille, sur sa terre, n'a pas de petit menu : c'est leur carte qui en parle.
    if (l.chez !== undefined) return s.familles.nommer(l.chez);
    const b = boite(contoursDuLieu(this.etat, l).flat());
    const centre = Number.isFinite(b.x0) ? { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 } : { x: l.x, y: l.y };
    if (Number.isFinite(b.x0)) s.camera.montrer(b);
    const c = cibleDuLieu(l);
    this.edition = { cle, depose };
    if (!s.recolte.derouler('point' in c ? { point: centre } : c, centre, s.camera.versEcran(centre), 'maisonId' in c || 'exterieurId' in c)) this.edition = null;
    s.roulette.tenue = false;
  }
  /** Toucher le titre : le champ paraît, ou s'en va. */
  basculer(cle: string): void {
    this.edition = this.edition?.cle === cle ? null : { cle, depose: false };
  }
  /** « Garder ». Vrai : c'est fait. */
  garder(cle: string, texte: string): boolean {
    this.s.nouvelleAction();
    if (!this.s.recolte.appliquer(nommerLieu(this.etat, cle, texte))) return false;
    this.edition = null;
    return true;
  }
  /** Le panneau d'écriture vient d'être validé : sur une pancarte neuve, ce texte est aussi le nom du lieu. */
  finirPanneau(garde: boolean, texte: string): void {
    const { neuve } = this;
    this.neuve = null;
    if (garde && neuve && texte.trim() && pancarteDuLieu(this.etat, neuve.cle) === neuve.id) this.s.recolte.appliquer(nommerLieu(this.etat, neuve.cle, texte));
  }
  /** Ce que l'on écrit deviendra-t-il un nom ? Il n'a alors que 24 lettres. */
  get nomme(): boolean {
    return this.neuve !== null;
  }

  // ───────────── Effacer ─────────────

  /** Le pays quand la question s'est posée : « Oui » applique un geste calculé sur lui. */
  private pays: EtatJeu | null = null;
  /** « Oui » est attendu : le temps s'arrête (`Session.avancer`), sinon « Oui » ramènerait le pays à l'instant de la question. */
  get attend(): boolean {
    return !!this.question?.efface;
  }
  /** Le pays a changé quand même (une commande, un raccourci) : le geste retenu ne vaut plus, il est à refaire. */
  revoir(): void {
    if (this.attend && this.pays && !memePays(this.pays, this.etat)) this.oublier();
  }
  /** La question s'en va, et rien ne s'applique : on a pris un autre outil, ou ouvert une page par-dessus. */
  oublier(): void {
    if (!this.attend) return;
    this.question = this.pays = this.ensuite = null;
    this.retenu = false;
    this.s.version++;
  }
  /** Ce geste effacerait un nom : la question d'abord. Vrai : le geste attend « Oui ». Le redemander la retire. */
  perdrait(avant: EtatJeu, apres: EtatJeu): boolean {
    return (this.retenu = this.effacerait(avant, apres));
  }
  /** Le dernier geste attend « Oui », ou l'on vient d'y renoncer : rien n'a changé. Il ne vaut que pour ce geste : `aRetenu` le lit et l'oublie. */
  retenu = false;
  /** À lire juste après `Partie.valider`. */
  aRetenu(): boolean {
    const { retenu } = this;
    this.retenu = false;
    return retenu;
  }
  private effacerait(avant: EtatJeu, apres: EtatJeu): boolean {
    if (this.accepte) return false;
    const perdus = nomsPerdus(avant, apres);
    const [p] = perdus;
    // Un autre geste a passé : la question d'avant ne vaut plus.
    if (!p) { if (this.question?.efface) this.question = null; return false; }
    const texte = direPerte(perdus.map((x) => x.nom));
    const ou = (e: EtatJeu): Vec | undefined => e.exterieurs.find((x) => x.id === p.id);
    const [la, ici] = [ou(avant), ou(apres)];
    // Le bâtiment ou l'atelier lui-même n'est plus là ; couvert par une halle, ou réuni à un autre, il est encore debout.
    const objet = p.cle.slice(p.cle.indexOf('/') + 1);
    const demoli = p.disparu && /^(maison|objet)\//.test(p.cle) && ![...apres.maisons, ...(apres.enceintes ?? []), ...apres.exterieurs].some((x) => x.id === objet);
    // La pancarte s'en va, on l'éloigne, ou c'est le lieu qui se retire : une clôture ôtée, un chemin sur le bord du champ.
    const [titre, fait] = demoli ? ['Démolir ce lieu ?', 'Lieu démoli, nom effacé.'] : p.disparu ? ['Effacer ce nom ?', 'Nom effacé.'] : p.partie ? ['Enlever la pancarte ?', 'Pancarte enlevée.'] : la && ici && (la.x !== ici.x || la.y !== ici.y) ? ['Éloigner la pancarte ?', 'Pancarte éloignée.'] : ['Séparer la pancarte de ce lieu ?', 'La pancarte n’est plus à ce lieu.'];
    if (this.question?.texte === texte) { this.question = null; this.s.version++; return true; }
    this.ensuite = null;
    this.pays = this.etat;
    this.question = {
      titre, texte, efface: true,
      choix: [{ mot: 'Oui', voix: `Oui : ${titre.replace(' ?', '').toLowerCase()}. ${texte}`, faire: () => {
        this.accepte = true;
        try { this.s.partie.valider(apres, avant); } finally { this.accepte = false; }
        this.s.selection.revalider(this.etat);
        this.s.nouvelleAction();
        this.s.avis(p.disparu || !p.nu ? fait : `${fait} On lit « ${p.nu} ».`, 'info', true);
        this.ensuite?.();
        this.ensuite = null;
      } }],
    };
    this.s.vibrer(12);
    this.s.version++;
    return true;
  }
  /** Ce que l'outil fera quand « Oui » aura appliqué son geste ; il le donne juste après s'être vu retenir. */
  ensuite: (() => void) | null = null;
  /** Une commande réunirait deux lieux nommés : la question d'abord, puis `oui`. Vrai : on attend la réponse. */
  reunirait(noms: readonly string[], oui: () => void): boolean {
    if (!noms.length) return false;
    const texte = direPerte(noms);
    if (this.question?.texte === texte) this.question = null;
    else [this.pays, this.question] = [this.etat, { titre: 'Réunir ces champs ?', texte, efface: true, choix: [{ mot: 'Oui', voix: `Oui : réunir ces champs. ${texte}`, faire: oui }] }];
    this.s.version++;
    return true;
  }
  viser(i: number | null): void {
    if (this.vise === i) return;
    this.vise = i;
    this.s.version++;
  }
  /** `i` : le bouton touché ; null : on a touché à côté. */
  repondre(i: number | null): void {
    this.revoir();
    const { question } = this;
    if (!question) return;
    this.question = null;
    this.vise = null;
    this.retenu = false;
    if (i === null) this.ensuite = null;
    this.s.version++;
    if (i === null) question.sinon?.();
    else question.choix[i]?.faire();
  }
}
