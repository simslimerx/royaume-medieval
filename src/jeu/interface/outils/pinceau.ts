import type { NomIcone } from '../icones';
import { bouches, enJours, moissonSur } from '../moissons';
import { type Devis, type ResultatDetaille, agrandirTerrain, casesDuPinceau, debroussailler, devisDebroussaillage, devisTerrain, estAMoi, rendreTerrain } from '../../../modele';
import type { Vec } from '../../../rendu/contrat';
import type { IdRessource } from '../../../donnees/ressources';
import { quantiteEnClair } from '../../../economie';
import { type IdCulture, TERRASSEMENT, acheterTerrain, besoinsActifs, casesGalerie, devisAchat, devisTerrassement, trierRoche, quantiteDe, recolteActive, trierChamp, trierPre } from '../lectures';
import type { EtatJeu } from '../../contrat';

/** Le pinceau du terrain : on peint des cases d'un mètre, on voit ce qu'elles donneraient, puis on valide le tout. */

export type Travail = 'agrandir' | 'rendre' | 'debroussailler' | 'champ' | 'creuser' | 'remblayer' | 'galerie' | 'carriere' | 'salle' | 'pre';
/** Ce qui se peint sans regarder d'abord à qui est la terre : le devis le dit. */
export const CREUSER: ReadonlySet<Travail> = new Set(['champ', 'creuser', 'remblayer', 'galerie', 'carriere', 'salle', 'pre']);
const DE_TERRE: ReadonlySet<Travail> = new Set(['creuser', 'remblayer']);
const largeursDe = (t: Travail): readonly number[] => (t === 'galerie' ? [1] : DE_TERRE.has(t) ? TERRASSEMENT.pinceaux : CREUSER.has(t) && t !== 'champ' && t !== 'pre' ? [1, 2, 3] : LARGEURS_PINCEAU);
export const TRAVAUX: readonly Travail[] = ['agrandir', 'rendre', 'debroussailler', 'champ'];
/** Largeurs du pinceau, en mètres. */
export const LARGEURS_PINCEAU: readonly number[] = [1, 3, 7];

type Cases = Devis['acceptees'];
/** Un morceau de la ligne au-dessus de la barre : une surface, un prix, ce que l'on récoltera. */
export interface Morceau {
  texte: string;
  /** Son image ; les pièces n'en ont pas parmi les ressources. */
  ressource?: IdRessource | 'pieces';
  /** Une pièce toute prête de la caravane : son symbole. */
  icone?: NomIcone;
  /** `manque` : on n'en a pas assez, et ce qu'il en faut ; `gain` : ce que l'on en tirera. */
  ton?: 'manque' | 'gain';
  /** Ce que l'on en a et ce qu'il en faut, quand il en manque : `texte` les dit tous les deux. */
  la?: number;
  faut?: number;
}
/** Ce que l'on a et ce qu'il faut : « 9 / 16 » en rouge s'il en manque, sinon le nombre seul. */
export const besoin = (etat: EtatJeu, ressource: IdRessource, faut: number, la = quantiteDe(etat, ressource)): Morceau => (la + 1e-6 < faut ? { texte: `${nombre(Math.floor(la))}\u00a0/\u00a0${nombre(faut)}`, ressource, ton: 'manque', la: Math.floor(la), faut } : { texte: nombre(faut), ressource });
export interface ApercuZone {
  /** La ligne du bas. */
  morceaux?: readonly Morceau[];
  /** Ce qu'elle ne dit pas, et qui se lit en haut. */
  suite?: string;
  acceptees: Cases;
  refusees: Cases;
  /** Une ligne de mesure, et une phrase quand quelque chose ne va pas. */
  resume: string;
  raison?: string;
  /** Vrai si Valider ferait quelque chose. */
  possible: boolean;
  /** Creuser : cases à acheter d'abord. */
  aAcheter?: Cases;
}

const nombre = (n: number): string => n.toLocaleString('fr-FR').replace(/\u202f/g, '\u00a0');
export const texteSurface = (n: number): string => `${nombre(n)}\u00a0m²`;
/** Milieu de la case touchée : un pinceau de 3 m en couvre alors toujours trois de large. */
const auMilieu = (p: Vec): Vec => ({ x: Math.floor(p.x) + 0.5, y: Math.floor(p.y) + 0.5 });
/** Un pinceau de deux mètres se cale sur un coin de case : il en couvre alors deux de large, pas trois. */
const caler = (p: Vec, largeur: number): Vec => (largeur % 2 ? auMilieu(p) : { x: Math.round(p.x), y: Math.round(p.y) });
const RIEN: ApercuZone = { acceptees: [], refusees: [], resume: '', possible: false };

export class Pinceau {
  travail: Travail = 'agrandir';
  largeur = 3;
  gomme = false;
  /** L'étage de la mine où l'on trace : −1 de plain-pied, puis plus bas. */
  private etage_ = -1;
  get etage(): number {
    return this.etage_;
  }
  set etage(n: number) {
    if (n === this.etage_) return;
    this.etage_ = n;
    // Les mêmes cases, ailleurs : leur devis change.
    this.change = true;
    this.version++;
  }
  /** Ce qu'on sème dans le champ que l'on peint. */
  culture: IdCulture = 'legumes';
  /** Où se trouve le pinceau (m) : sous le doigt pendant qu'il peint, sous la souris le reste du temps. */
  ici: Vec | null = null;
  /** Augmente dès que la zone peinte ou son devis change. */
  version = 0;
  apercu: ApercuZone = RIEN;
  private readonly peintes = new Set<number>();
  /** Un trait : les cases qu'il a ajoutées ou effacées. */
  private traits: { cases: number[]; gomme: boolean }[] = [];
  private encours: { cases: number[]; gomme: boolean } | null = null;
  private devisDe: { etat: EtatJeu; travail: Travail } | null = null;
  private change = false;
  private repos = 0;

  get vide(): boolean {
    return !this.peintes.size;
  }
  get peutReculer(): boolean {
    return this.traits.length > 0;
  }

  choisirTravail(t: Travail): void {
    if (t === this.travail) return;
    const avant = this.travail;
    this.travail = t;
    const l = largeursDe(t);
    // Un canal se prend à deux mètres : en deçà il s'enjambe, au-delà il est long à faire.
    if (DE_TERRE.has(t) ? !DE_TERRE.has(avant) : !l.includes(this.largeur)) this.largeur = l.includes(2) ? 2 : l[Math.min(1, l.length - 1)]!;
    this.gomme = false;
    this.vider();
  }
  /** On reprend le pinceau : ni tracé, ni gomme d'avant. */
  neuf(): void {
    this.gomme = false;
    this.vider();
  }
  choisirCulture(c: IdCulture): void {
    this.choisirTravail('champ');
    this.culture = c;
    this.change = true;
    this.version++;
  }
  largeurSuivante(): void {
    const l = largeursDe(this.travail);
    this.largeur = l[(l.indexOf(this.largeur) + 1) % l.length]!;
    this.version++;
  }

  /** Cases que la gomme vient de toucher : elles effacent aussi ce qui était déjà tracé. */
  gommees: { x: number; y: number }[] = [];
  get deTerre(): boolean {
    return DE_TERRE.has(this.travail);
  }
  commencer(): void {
    this.gommees = [];
    this.encours = { cases: [], gomme: this.gomme };
  }
  /** Passe le pinceau de `a` à `b` (m). */
  passer(etat: EtatJeu, a: Vec, b: Vec): void {
    const t = this.encours;
    if (!t) return;
    this.ici = b;
    this.version++;
    const { largeur } = etat.terrain;
    for (const c of this.travail === 'galerie' ? casesGalerie([a, b]) : casesDuPinceau(etat, [caler(a, this.largeur), caler(b, this.largeur)], this.largeur / 2)) {
      const k = c.y * largeur + c.x;
      // Ce qui ne change rien ne se peint pas : son propre terrain quand on agrandit, celui des autres sinon.
      if (t.gomme) this.gommees.push(c);
      if (!t.gomme && !CREUSER.has(this.travail) && estAMoi(etat, c.x, c.y) === (this.travail === 'agrandir')) continue;
      if (t.gomme ? !this.peintes.delete(k) : this.peintes.has(k)) continue;
      if (!t.gomme) this.peintes.add(k);
      t.cases.push(k);
      this.change = true;
    }
  }
  finirTrait(garder: boolean): void {
    const t = this.encours;
    this.encours = null;
    if (!t?.cases.length) return;
    if (garder) this.traits.push(t);
    else this.defaire(t);
  }
  private defaire(t: { cases: number[]; gomme: boolean }): void {
    for (const k of t.cases) if (t.gomme) this.peintes.add(k);
    else this.peintes.delete(k);
    this.change = true;
    this.version++;
  }
  /** Efface le dernier trait. Faux s'il n'y en a pas. */
  reculer(): boolean {
    const t = this.traits.pop();
    if (t) this.defaire(t);
    return !!t;
  }
  vider(): void {
    this.encours = null;
    this.traits = [];
    this.peintes.clear();
    this.change = true;
    this.version++;
  }

  /** Les cases peintes. */
  zone(etat: EtatJeu): Cases {
    return this.cases(etat.terrain.largeur);
  }
  private cases(largeur: number): Cases {
    return [...this.peintes].map((k) => ({ x: k % largeur, y: Math.floor(k / largeur) }));
  }

  /** Refait le devis s'il le faut. `dt` : une très grande zone ne le refait pas à chaque image. */
  suivre(etat: EtatJeu, dt = Infinity): void {
    this.repos -= dt;
    const pareil = !this.change && this.devisDe?.travail === this.travail && memeTerrain(this.devisDe.etat, etat);
    if (pareil || (this.repos > 0 && this.encours)) return;
    const debut = performance.now();
    this.change = false;
    this.devisDe = { etat, travail: this.travail };
    this.apercu = this.vide ? RIEN : this.evaluer(etat, this.cases(etat.terrain.largeur));
    this.version++;
    this.repos = (Math.min(200, 4 * (performance.now() - debut)) - 16) / 1000;
  }

  private evaluer(etat: EtatJeu, cases: Cases): ApercuZone {
    if (this.travail === 'champ') {
      const t = trierChamp(etat, cases, this.culture);
      const graines = Math.ceil(t.graines);
      const m = moissonSur(etat, this.culture, t.bonnes);
      const n = bouches(etat);
      // Des cases bonnes et d'autres non : on dit combien, et pourquoi.
      const refus = t.valide && t.refusees.length && t.raison ? ` · ${nombre(t.refusees.length)}\u00a0m² impossibles : ${t.raison}` : '';
      return {
        acceptees: t.bonnes, refusees: t.refusees, possible: t.valide, ...(t.raison && { raison: t.raison }),
        morceaux: [{ texte: texteSurface(t.bonnes.length) }, besoin(etat, 'graines_plants', graines), ...(m ? [{ texte: `+${nombre(m.gros[1])}`, ressource: m.gros[0], ton: 'gain' as const }] : [])],
        suite: t.valide || !t.raison ? [m?.jours ? `Environ ${m.quoi} : nourrit ${n > 1 ? `tes ${n} bouches ` : ''}${enJours(m.jours / n)}` : m ? `Environ ${m.quoi}` : '', t.valide && t.refusees.length && t.raison ? `${nombre(t.refusees.length)}\u00a0m² impossibles : ${t.raison}` : '', t.tard ?? ''].filter(Boolean).join(' · ') : t.raison,
        resume: t.valide || !t.raison ? `${texteSurface(t.bonnes.length)} · ${m ? `environ ${m.quoi} · ` : ''}${!m?.jours ? '' : `nourrit ${n > 1 ? `tes ${n} bouches ` : ''}${enJours(t.jours / n).replace(/ /g, '\u00a0')} · `}${nombre(graines)}\u00a0graine${graines > 1 ? 's' : ''}, tu en as ${nombre(Math.floor(quantiteDe(etat, 'graines_plants')))}${refus}${t.tard ? ` · ${t.tard}` : ''}` : t.raison,
      };
    }
    if (this.travail === 'pre') {
      const t = trierPre(etat, cases);
      return { acceptees: t.bonnes, refusees: t.refusees, possible: t.valide, ...(t.raison && { raison: t.raison }), morceaux: [{ texte: texteSurface(t.bonnes.length) }, { texte: `+${nombre(Math.floor(t.bottes))}`, ressource: 'fourrage', ton: 'gain' }], suite: t.raison ?? `${quantiteEnClair('fourrage', Math.floor(t.bottes))} par coupe, deux coupes l’an`, resume: t.valide || !t.raison ? `${texteSurface(t.bonnes.length)} de pré · ${quantiteEnClair('fourrage', Math.floor(t.bottes))} par coupe, deux coupes l’an` : t.raison };
    }
    if (this.travail === 'creuser' || this.travail === 'remblayer') {
      const d = devisTerrassement(etat, cases, this.travail);
      const n = d.bonnes.length;
      const h = Math.max(1, Math.round(d.heures));
      const nom = this.travail === 'remblayer' ? 'Combler' : d.enEau ? 'Canal' : 'Fossé';
      return { acceptees: d.bonnes, refusees: d.refusees, possible: d.valide, ...(d.raison && { raison: d.raison }), ...(d.aAcheter.length && { aAcheter: d.aAcheter }), morceaux: [{ texte: texteSurface(n) }, { texte: `${nombre(h)}\u00a0heure${h > 1 ? 's' : ''}` }], suite: n ? [d.enEau ? 'L’eau viendra' : '', d.avis ?? '', d.raison ?? ''].filter(Boolean).join(' · ') : d.raison ?? 'Rien à faire ici', resume: n ? [`${nom} : ${texteSurface(n)}`, `${nombre(h)}\u00a0h`, d.enEau ? 'l’eau viendra' : '', d.avis ?? '', d.raison ?? ''].filter(Boolean).join(' · ') : (d.raison ?? 'Rien à faire ici') };
    }
    if (this.travail === 'galerie' || this.travail === 'carriere' || this.travail === 'salle') {
      const d = trierRoche(etat, this.travail, cases, this.travail === 'galerie' ? this.etage_ : -1);
      const n = d.bonnes.length;
      const nom = this.travail === 'galerie' && this.etage_ < -1 ? `Galerie, étage −${-this.etage_}` : { galerie: 'Mine', carriere: 'Carrière', salle: 'Demeure' }[this.travail];
      const bois = d.devis.materiaux.map((m) => quantiteEnClair(m.ressource, Math.ceil(m.voulu)));
      const gain = Object.entries(d.donne).filter(([, q]) => (q ?? 0) >= 1).map(([r, q]) => `+${quantiteEnClair(r as IdRessource, Math.floor(q!))}`);
      return { acceptees: d.bonnes, refusees: d.refusees, possible: d.valide, ...(d.raison && { raison: d.raison }), morceaux: [{ texte: texteSurface(n) }, { texte: `${nombre(Math.round(d.devis.heures))}\u00a0h` }, ...d.devis.materiaux.map((m) => besoin(etat, m.ressource, Math.ceil(m.voulu), m.enReserve)), ...Object.entries(d.donne).filter(([, q]) => (q ?? 0) >= 1).map(([r, q]): Morceau => ({ texte: `+${nombre(Math.floor(q!))}`, ressource: r as IdRessource, ton: 'gain' }))], suite: d.raison ?? '', resume: d.valide ? [`${nom} : ${texteSurface(n)}`, `${nombre(Math.round(d.devis.heures))}\u00a0h`, ...bois, ...gain].join(' · ') : (d.raison ?? 'Rien à creuser ici') };
    }
    if (this.travail === 'agrandir' && besoinsActifs(etat)) {
      const d = devisAchat(etat, cases);
      const n = d.acceptees.length;
      const prix = d.pieces ? `${nombre(d.pieces)}\u00a0pièce${d.pieces > 1 ? 's' : ''}` : '';
      const bon = d.offerts ? `${d.offerts === n ? '' : `${texteSurface(d.offerts)} `}avec ton bon, il en reste ${texteSurface(d.resteDuBon)}` : '';
      return { acceptees: d.acceptees, refusees: d.refusees, possible: n > 0 && d.assez, ...(d.raison && { raison: d.raison }), morceaux: [{ texte: texteSurface(n) }, ...(d.pieces ? [{ texte: d.assez ? nombre(d.pieces) : `${nombre(Math.floor(etat.simulation?.pieces ?? 0))}\u00a0/\u00a0${nombre(d.pieces)}`, ressource: 'pieces' as const, ...(!d.assez && { ton: 'manque' as const }) }] : [])], suite: !n ? 'Rien à ajouter ici' : !d.assez ? d.raison ?? '' : bon && `${bon[0]!.toUpperCase()}${bon.slice(1)}`, resume: !n ? 'Rien à ajouter ici' : !d.assez ? d.raison! : `+${texteSurface(n)} · ${[bon, prix].filter(Boolean).join(' · ')}` };
    }
    if (this.travail === 'agrandir') {
      const d = devisTerrain(etat, cases);
      const n = d.acceptees.length;
      return { ...d, possible: n > 0, morceaux: [{ texte: texteSurface(n) }, { texte: 'Gratuit' }], resume: n ? `+${texteSurface(n)} · ${nombre(d.prix)}\u00a0pièce${d.prix > 1 ? 's' : ''}, gratuit pour l’instant` : 'Rien à ajouter ici' };
    }
    if (this.travail === 'rendre') {
      const r = rendreTerrain(etat, cases);
      return r.ok
        ? { acceptees: cases, refusees: [], possible: true, morceaux: [{ texte: texteSurface(cases.length) }], resume: `${texteSurface(cases.length)} à rendre` }
        : { acceptees: [], refusees: cases, possible: false, resume: `${texteSurface(cases.length)} : impossible`, suite: r.raison, raison: r.raison };
    }
    const { buissons: n } = devisDebroussaillage(etat, cases);
    return { acceptees: cases, refusees: [], possible: n > 0, morceaux: [{ texte: `${nombre(n)} buisson${n > 1 ? 's' : ''}` }], ...(!n && { raison: 'Aucun buisson ici' }), resume: n ? `${nombre(n)} buisson${n > 1 ? 's' : ''} à couper${recolteActive(etat) ? '' : ', gratuit pour l’instant'}` : 'Aucun buisson dans cette zone' };
  }

  /** Ce que donnerait Valider maintenant. */
  resultat(etat: EtatJeu): ResultatDetaille {
    const cases = this.cases(etat.terrain.largeur);
    return this.travail === 'agrandir' ? (besoinsActifs(etat) ? acheterTerrain : agrandirTerrain)(etat, cases) : this.travail === 'rendre' ? rendreTerrain(etat, cases) : debroussailler(etat, cases);
  }
}

/** Rien de ce qui compte pour le devis n'a bougé (l'heure, elle, change à chaque image). */
const memeTerrain = (a: EtatJeu, b: EtatJeu): boolean => a.carte === b.carte && a.maisons === b.maisons && a.exterieurs === b.exterieurs && a.traces === b.traces && a.meubles === b.meubles && a.simulation?.parcelles === b.simulation?.parcelles && a.simulation?.terrassement === b.simulation?.terrassement && a.simulation?.montagne === b.simulation?.montagne && a.simulation?.terrainOffert === b.simulation?.terrainOffert && a.simulation?.pieces === b.simulation?.pieces;

/** Rond du pinceau, à montrer sous le doigt ou la souris. */
export function rondPinceau(p: Pinceau): Vec[] {
  const { ici } = p;
  if (!ici) return [];
  const r = Math.max(0.5, p.largeur / 2);
  return Array.from({ length: 28 }, (_, i) => ({ x: ici.x + Math.cos((i * Math.PI) / 14) * r, y: ici.y + Math.sin((i * Math.PI) / 14) * r }));
}
