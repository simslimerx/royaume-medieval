import type { Vec } from '../../rendu/contrat';
import { METIERS } from '../../donnees/metiers';
import { nombre } from '../../economie';
import { casesDuPinceau } from '../../modele';
import { type CasePeinte, type Consigne, ID_JOUEUR, type SorteZone, type Zone as ZoneDuPays, aFaireDans, casesPeintes, effacerTerre, essayerZone, estFemme, gens, lesZones, peindreTerre, zonePeinte } from './lectures';
import type { Masque } from '../contrat';
import { casesDes, contientCase } from '../../modele/masque';
import type { Marque, ZonePeinte } from '../contrat';
import type { GesteOutil } from './outils/types';
import type { Session } from './session';

/**
 * Dire sur la carte ce qu'on veut de ses gens. Deux façons : peindre au doigt où un travail se fait, pour un ordre permanent ou un
 * avis ; ou montrer à quelqu'un ce qu'il doit faire, en touchant un arbre, un chantier, le sol. Un petit panneau (`ordres.ts`) guide le joueur.
 */

export type Zone = NonNullable<Consigne['zone']>;
type EnCours =
  | { genre: 'zone'; travaux: Consigne['travaux']; zone: Zone | null; rendre(z: Zone | null): void }
  | { genre: 'montrer'; personneId: string }
  | { genre: 'terre'; sorte: SorteZone; /** La zone que l'on repeint. */ id?: string; a?: string; /** C'est peint : reste à dire à qui. */ qui: boolean; /** À louer ou à vendre : c'est peint, reste à fixer le prix. */ prix?: ReglageTerre; /** Le prix déjà réglé, si l'on revient au pinceau. */ voulu?: number; rendre(faite: boolean): void }
  | { genre: 'carte'; /** Ceux que l'on a cochés : on ne voit que leurs zones. Au départ, personne. */ coches: ReadonlySet<string>; rendre(): void };
/** Le prix que l'on fixe ; `raison` : ce qui retiendrait encore les familles d'y venir. */
export interface ReglageTerre { plusTard?: true; valeur: number; conseille: number; auPlus: number; plafond: number; raison?: string }
/** Une couleur par employé, loin de l'herbe et du doré du pinceau. Au-delà, on tourne autour du cercle des teintes : jamais deux fois la même. */
const COULEURS = ['#2f6fd0', '#e0572e', '#8a3fb0', '#12a5a0', '#d63f86', '#f2f2ea', '#7a4a22', '#e8b400'] as const;
function couleurDe(i: number): string {
  if (i < COULEURS.length) return COULEURS[i]!;
  const [t, s, l] = [(i * 137.508) % 360, 0.72, [0.42, 0.6, 0.76][i % 3]!];
  const f = (n: number): string => { const k = (n + t / 30) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); };
  return `#${f(0)}${f(8)}${f(4)}`;
}

/** Rayon du pinceau (m) : assez gros pour un doigt, assez fin pour contourner une maison. */
const PINCEAU = 2;
/** Compter ce qu'il y a à faire se refait au plus à ce rythme pendant le geste (ms). */
const COMPTER = 90;
/** Ce qu'on voit autour de la zone, ou de son personnage, en commençant (m). */
const AUTOUR = 32;

const casesDuMasque = (m: Masque): Iterable<CasePeinte> => casesDes(m.lignes.entries());
const PERSONNE: ReadonlySet<string> = new Set();
/** « Margot, cuisinière ». */
const metierDe = (p: Parameters<typeof estFemme>[0] & { vocation: keyof typeof METIERS }): string => { const m = METIERS[p.vocation]; return (estFemme(p) && 'elle' in m && m.elle) || m.nom; };
/** Une couleur par sorte de zone, sur la carte. */
export const COULEURS_TERRES: Readonly<Record<SorteZone, string>> = { commune: '#159a9a', personnelle: '#7a3fa0', louer: '#e0861a', vendre: '#c93a78' };
/** « À toi », « À Robin ». */
export function nomDeZone(etat: Parameters<typeof lesZones>[0] & { simulation?: { personnes?: readonly { id: string; nom: string }[]; familles?: { familles: readonly { id: string; nom: string }[] } } }, z: Pick<ZoneDuPays, 'sorte' | 'a' | 'famille'>): string {
  const chez = z.famille === undefined ? undefined : etat.simulation?.familles?.familles.find((f) => f.id === z.famille)?.nom;
  if (chez !== undefined) return `${z.sorte === 'louer' ? 'Louée' : 'Vendue'} aux ${chez}`;
  if (z.sorte !== 'personnelle') return { commune: 'Commune', louer: 'Zone à louer', vendre: 'Zone à vendre' }[z.sorte];
  const nom = etat.simulation?.personnes?.find((p) => p.id === z.a)?.nom;
  return z.a === undefined || z.a === ID_JOUEUR ? 'À toi' : nom ? `À ${nom}` : 'À quelqu’un';
}
export interface EmployeSurLaCarte { id: string; nom: string; couleur: string; zones: readonly Zone[] }
export class Dictee {
  enCours: EnCours | null = null;
  /** Le doigt efface au lieu de peindre. */
  gomme = false;
  private peintes = new Map<string, CasePeinte>();
  private montree: ZonePeinte = { sens: 'ajout', acceptees: [], refusees: [] };
  private combien = 0;
  private compte = 0;

  constructor(private readonly s: Session) {}

  /** `depuis` : la zone déjà peinte ; un rond d'avant se remplit d'abord de cases. `rendre` reçoit le nouveau, ou null si le joueur renonce. */
  choisirZone(travaux: Consigne['travaux'], depuis: Zone | undefined, rendre: (z: Zone | null) => void): void {
    this.commencer({ genre: 'zone', travaux, zone: depuis ?? null, rendre });
    this.gomme = false;
    this.repeindre(!depuis ? [] : depuis.cases ? casesPeintes(depuis) : casesDuPinceau(this.s.partie.etat, [depuis], depuis.rayon));
    const o = depuis ?? this.s.promeneur.ou();
    const r = Math.max(AUTOUR, (depuis?.rayon ?? 0) * 1.15);
    if (o) this.s.camera.recadrer({ x0: o.x - r, y0: o.y - r, x1: o.x + r, y1: o.y + r * 1.4 }, { marge: 0 });
    this.compter(true);
  }
  /** Peindre à qui est la terre. La commune est une seule zone, que l'on agrandit ou rogne ; une personnelle se peint, puis on dit à qui. Le temps attend. */
  peindreTerres(sorte: SorteZone, id: string | undefined, rendre: (faite: boolean) => void): void {
    const zones = lesZones(this.s.partie.etat);
    if (!zones) return;
    const siennes = zones.filter((z) => z.famille === undefined && z.sorte === sorte && (sorte === 'commune' || z.id === id));
    this.commencer({ genre: 'terre', sorte, qui: false, ...(siennes[0] && { id: siennes[0].id, ...(siennes[0].a !== undefined && { a: siennes[0].a }) }), rendre });
    this.s.partie.suspendre();
    this.gomme = false;
    this.repeindre(siennes.flatMap((z) => [...casesDuMasque(z.masque)]));
    // Tout son terrain, ou la zone que l'on repeint.
    this.cadrerSur(id !== undefined ? this.montree.acceptees : [...casesDuMasque(this.s.partie.etat.carte!.possede)]);
    this.s.version++;
  }
  private cadrerSur(cases: readonly CasePeinte[]): void {
    if (!cases.length) return;
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const c of cases) { x0 = Math.min(x0, c.x); y0 = Math.min(y0, c.y); x1 = Math.max(x1, c.x + 1); y1 = Math.max(y1, c.y + 1); }
    // Plus de place en bas : le petit panneau y est, et ne doit rien cacher.
    this.s.camera.recadrer({ x0: x0 - 3, y0: y0 - 3, x1: x1 + 3, y1: y1 + 3 + Math.max(8, (Math.max(x1 - x0, y1 - y0)) * 0.55) }, { marge: 0 });
  }
  get terre(): Extract<EnCours, { genre: 'terre' }> | null {
    return this.enCours?.genre === 'terre' ? this.enCours : null;
  }
  /** À qui peut être une zone personnelle : lui, puis ses gens. */
  get aQui(): readonly { id: string; nom: string }[] {
    return (this.s.partie.etat.simulation?.personnes ?? []).filter((p) => p.statut === 'joueur' || p.statut === 'solde')
      .sort((a, b) => Number(b.statut === 'joueur') - Number(a.statut === 'joueur')).map((p) => ({ id: p.id, nom: p.statut === 'joueur' ? 'Toi' : p.vocation && p.contrat ? `${p.nom}, ${metierDe(p)}` : p.nom }));
  }
  /** « À Robin » : la zone peinte est à lui. */
  donnerA(a: string): void {
    const e = this.terre;
    if (e?.qui) this.garderTerre({ ...e, a });
  }
  /** Le prix de la zone que l'on vient de peindre. */
  fixerPrix(valeur: number): void {
    const e = this.terre;
    if (!e?.prix) return;
    this.enCours = { ...e, prix: { ...e.prix, valeur } };
    this.s.version++;
  }
  private garderTerre(e: Extract<EnCours, { genre: 'terre' }>): void {
    const { s } = this;
    const { etat } = s.partie;
    const cases = [...this.peintes.values()];
    // Plusieurs morceaux de commun n'en font plus qu'un.
    const autres = e.sorte === 'commune' ? (lesZones(etat) ?? []).filter((z) => z.sorte === 'commune' && z.id !== e.id) : [];
    let r = cases.length ? peindreTerre(etat, { sorte: e.sorte, cases, ...(e.id !== undefined && { id: e.id }), ...(e.a !== undefined && { a: e.a }), ...(e.prix && { prix: e.prix.valeur }) }) : effacerTerre(etat, e.id!);
    if (r.ok && !cases.length) for (const z of autres) { const q = effacerTerre(r.etat, z.id); if (q.ok) r = q; }
    if (!s.recolte.appliquer(r)) return;
    s.vibrer(12);
    this.finirTerre(e, true);
  }
  private finirTerre(e: Extract<EnCours, { genre: 'terre' }>, faite: boolean): void {
    this.enCours = null;
    this.s.partie.reprendre();
    this.s.version++;
    e.rendre(faite);
  }
  montrer(personneId: string): void {
    this.commencer({ genre: 'montrer', personneId });
  }
  private commencer(e: EnCours): void {
    const { s } = this;
    // La carte des zones se regarde seulement : la carte bouge sous le doigt, rien ne s'y touche.
    const outil = e.genre === 'carte' || e.genre === 'terre' ? 'regarder' : 'agir';
    if (s.outil !== outil) s.changerOutil(outil);
    s.nouvelleAction();
    s.ouvrir(null);
    this.enCours = e;
  }
  /** La carte des zones : celles de tous ses employés, une couleur chacun. `rendre` : on la referme. */
  voirLesZones(rendre: () => void): void {
    this.commencer({ genre: 'carte', coches: PERSONNE, rendre });
  }
  private employesVus: { consignes: readonly unknown[]; liste: readonly EmployeSurLaCarte[] } | null = null;
  /** Ceux qui ont une zone, avec leur couleur. La même liste tant que personne n'arrive, ne part ni ne change de travaux : on la demande à chaque image. */
  get employes(): readonly EmployeSurLaCarte[] {
    const gensLa = (this.s.partie.etat.simulation?.personnes ?? []).filter((p) => p.statut === 'solde');
    const consignes = gensLa.map((p) => p.consignes);
    if (this.employesVus && consignes.length === this.employesVus.consignes.length && consignes.every((c, i) => c === this.employesVus!.consignes[i])) return this.employesVus.liste;
    const eux = gensLa.filter((p) => p.consignes.some((c) => c.zone));
    const pareils = (nom: string): boolean => eux.filter((p) => p.nom === nom).length > 1;
    const liste = eux.map((p, i) => ({ id: p.id, nom: pareils(p.nom) ? `${p.nom}, ${metierDe(p)}` : p.nom, couleur: couleurDe(i), zones: p.consignes.flatMap((c) => c.zone ?? []) }));
    this.employesVus = { consignes, liste };
    return liste;
  }
  get carteOuverte(): boolean {
    return this.enCours?.genre === 'carte';
  }
  /** Ceux que l'on a cochés sur la carte des zones. */
  get coches(): ReadonlySet<string> {
    return this.enCours?.genre === 'carte' ? this.enCours.coches : PERSONNE;
  }
  /** Coche ou décoche ; `null` : tout le monde, ou plus personne si tous l'étaient. La carte va à ce que l'on vient de cocher. */
  cocher(id: string | null): void {
    const e = this.enCours;
    if (e?.genre !== 'carte') return;
    const tous = this.employes.map((g) => g.id);
    const coches = new Set(id === null ? (tous.every((x) => e.coches.has(x)) ? [] : tous) : e.coches);
    if (id !== null && !coches.delete(id)) coches.add(id);
    this.enCours = { ...e, coches };
    this.cadrer();
    this.s.version++;
  }
  private cadrer(): void {
    const l = this.employes.filter((g) => this.coches.has(g.id)).flatMap((g) => g.zones);
    if (l.length) this.s.camera.recadrer({ x0: Math.min(...l.map((z) => z.x - z.rayon)) - 4, y0: Math.min(...l.map((z) => z.y - z.rayon)) - 4, x1: Math.max(...l.map((z) => z.x + z.rayon)) + 4, y1: Math.max(...l.map((z) => z.y + z.rayon)) + 4 }, { marge: 0 });
  }
  private carte: { liste: unknown; coches: unknown; zones: readonly ZonePeinte[] } | null = null;
  /** Les zones à peindre sur la carte des zones ; null : on ne la regarde pas. La même liste tant que rien ne change. */
  get zonesDeTous(): readonly ZonePeinte[] | null {
    const t = this.terre;
    if (t) return this.autresTerres(t);
    if (this.enCours?.genre !== 'carte') return null;
    const [liste, { coches }] = [this.employes, this];
    if (this.carte?.liste !== liste || this.carte.coches !== coches) {
      const vues = new Map<number, string>();
      const large = this.s.partie.etat.terrain.largeur;
      this.carte = { liste, coches, zones: liste.filter((g) => coches.has(g.id)).flatMap((g) => g.zones.map((z): ZonePeinte => {
        const cases = z.cases ? casesPeintes(z) : casesDuPinceau(this.s.partie.etat, [z], z.rayon);
        // Là où un autre a déjà la sienne : des hachures, et l'on voit les deux.
        let hachures = false;
        for (const c of cases) { const k = c.y * large + c.x; const a = vues.get(k); if (a !== undefined && a !== g.id) hachures = true; vues.set(k, g.id); }
        return { sens: 'ajout', acceptees: cases, refusees: [], couleur: g.couleur, ...(hachures && { hachures }) };
      })) };
    }
    return this.carte!.zones;
  }
  private voisines: { zones: readonly ZoneDuPays[]; e: string; vues: readonly { zone: ZoneDuPays; peinte: ZonePeinte }[]; /** La même liste d'une image à l'autre : sinon la carte croit que tout a changé, et ne se repose jamais. */ peintes: readonly ZonePeinte[] } | null = null;
  /** Les autres zones du pays, autour de celle que l'on peint : on voit où l'on est, et ce que l'on couvre. */
  private autresTerres(t: { sorte: SorteZone; id?: string }): readonly ZonePeinte[] {
    this.lireVoisines(t);
    return this.voisines!.peintes;
  }
  private lireVoisines(t: { sorte: SorteZone; id?: string }): readonly { zone: ZoneDuPays; peinte: ZonePeinte }[] {
    const zones = lesZones(this.s.partie.etat) ?? [];
    const cle = `${t.sorte}/${t.id ?? ''}`;
    if (this.voisines?.zones !== zones || this.voisines.e !== cle) {
      const vues = zones.filter((z) => z.id !== t.id && (t.sorte !== 'commune' || z.sorte !== 'commune')).map((zone) => ({ zone, peinte: { sens: 'ajout', acceptees: [...casesDuMasque(zone.masque)], refusees: [], couleur: COULEURS_TERRES[zone.sorte], hachures: true } as ZonePeinte }));
      this.voisines = { zones, e: cle, vues, peintes: vues.map((v) => v.peinte) };
    }
    return this.voisines.vues;
  }
  /** À qui parle-t-on ? null : à son propre personnage. */
  get qui(): string | null {
    return this.enCours?.genre === 'montrer' ? this.enCours.personneId : null;
  }
  get zone(): boolean {
    return this.enCours?.genre === 'zone' || (this.enCours?.genre === 'terre' && !this.enCours.qui && !this.enCours.prix);
  }

  private repeindre(cases: readonly CasePeinte[]): void {
    this.peintes = new Map(cases.map((c) => [`${c.x},${c.y}`, c]));
    this.remontrer();
  }
  private remontrer(): void {
    const t = this.terre;
    this.montree = { sens: 'ajout', acceptees: [...this.peintes.values()], refusees: [], ...(t && { couleur: COULEURS_TERRES[t.sorte] }) };
  }
  /** Sa terre à lui : ni celle d'un voisin, ni celle qu'une famille a prise. */
  private aLui(c: CasePeinte): boolean {
    const { etat } = this.s.partie;
    return !!etat.carte && contientCase(etat.carte.possede, c.x, c.y) && !(etat.simulation?.familles?.familles ?? []).some(({ terre: t }) => t?.parcelle && c.x >= t.parcelle.x && c.x < t.parcelle.x + t.parcelle.l && c.y >= t.parcelle.y && c.y < t.parcelle.y + t.parcelle.h)
      && !(lesZones(etat) ?? []).some((z) => z.famille !== undefined && contientCase(z.masque, c.x, c.y));
  }
  /** Le doigt n'a touché que de la terre qui n'est pas à lui. */
  private ailleurs = false;
  /** Passe le pinceau ou la gomme de `a` à `b` (m). */
  private passer(a: Vec, b: Vec, fini: boolean): void {
    const e = this.enCours;
    if (!e || !this.zone) return;
    const touchees = casesDuPinceau(this.s.partie.etat, [a, b], PINCEAU);
    const bonnes = e.genre === 'terre' && !this.gomme ? touchees.filter((c) => this.aLui(c)) : touchees;
    this.ailleurs = !bonnes.length;
    for (const c of bonnes) if (this.gomme) this.peintes.delete(`${c.x},${c.y}`); else this.peintes.set(`${c.x},${c.y}`, c);
    this.remontrer();
    if (e.genre === 'zone') e.zone = zonePeinte(this.montree.acceptees);
    this.compter(fini);
    this.s.version++;
  }
  /** Les cases à peindre par-dessus la carte ; null : on ne choisit pas de zone. */
  get cases(): ZonePeinte | null {
    // Pendant que l'on fixe le prix, on voit toujours ce que l'on vient de peindre.
    return this.zone || this.terre?.prix ? this.montree : null;
  }
  /** Tout effacer, et recommencer. */
  vider(): void {
    if (!this.zone) return;
    this.repeindre([]);
    if (this.enCours?.genre === 'zone') this.enCours.zone = null;
    this.gomme = false;
    this.compter(true);
    this.s.version++;
  }
  changerGomme(oui: boolean): void {
    this.gomme = oui;
    this.s.version++;
  }
  private compter(fini: boolean): void {
    const e = this.enCours;
    const t = performance.now();
    if (e?.genre !== 'zone' || (!fini && t - this.compte < COMPTER)) return;
    this.compte = t;
    this.combien = e.zone ? aFaireDans(this.s.partie.etat, { travaux: e.travaux, zone: e.zone }) : 0;
  }
  toucher(ecran: Vec): void {
    const c = this.s.camera.versMonde(ecran);
    this.passer(c, c, true);
  }
  /** Le doigt peint en glissant. */
  geste(depart: Vec): GesteOutil | null {
    const e = this.enCours;
    if (!e || !this.zone) return null;
    const [avant, cases] = [e.genre === 'zone' ? e.zone : null, [...this.peintes.values()]];
    let ici = this.s.camera.versMonde(depart);
    this.passer(ici, ici, false);
    return {
      auDeuxieme: 'annuler',
      defile: false,
      bouger: (doigt) => { const la = this.s.camera.versMonde(doigt); this.passer(ici, la, false); ici = la; },
      finir: () => { this.compter(true); this.s.version++; },
      annuler: () => {
        if (e.genre === 'zone') e.zone = avant;
        this.repeindre(cases);
        this.compter(true);
        this.s.version++;
      },
    };
  }

  /** Ce que dit le petit panneau. */
  phrase(): string {
    const e = this.enCours;
    if (!e) return '';
    if (e.genre === 'carte') return this.employes.length ? '' : 'Aucun employé n’a encore de zone à lui. Peins-en une dans ses Travaux.';
    if (e.genre === 'montrer') {
      const g = gens(this.s.partie.etat).find((x) => x.id === e.personneId);
      return g ? `Montre à ${g.nom} ce qu’il doit faire : tiens le doigt sur un arbre, un chantier ou un champ, ou touche le sol pour l’y envoyer.${g.enAttente ? ' Il est trop loin : il n’a pas encore entendu tes ordres.' : ''}` : '';
    }
    if (e.genre === 'terre') {
      if (e.qui) return 'À qui est cette zone ?';
      if (e.prix) return `${e.sorte === 'louer' ? `Loyer par an${e.prix.plusTard ? ', payé dès que tu seras paysan libre' : ''}` : 'Prix de vente'}. Le jeu conseille ${nombre(e.prix.conseille)}\u00a0pièces. À ${nombre(e.prix.auPlus)}, une famille modeste refuse presque toujours.${e.prix.raison ? ` Personne ne viendra encore : ${e.prix.raison.charAt(0).toLowerCase()}${e.prix.raison.slice(1)}` : ''}`;
      if (this.ailleurs) return 'Cette terre n’est pas à toi : elle ne se peint pas.';
      const n = this.peintes.size;
      if (e.sorte === 'commune') return n ? `Zone commune, ${n}\u00a0m². Tes employés se servent de ce qui s’y trouve.` : 'Rien n’est commun : tes employés n’ont plus accès à tes réserves ni à tes ateliers.';
      if (e.sorte !== 'personnelle') return n ? `Zone ${e.sorte === 'louer' ? 'à louer' : 'à vendre'}, ${n}\u00a0m². Une famille y bâtira sa maison, ou prendra la tienne si elle est dedans.` : e.id === undefined ? `Peins avec le doigt la terre à ${e.sorte === 'louer' ? 'louer' : 'vendre'}. Deux doigts bougent la carte.` : 'Plus rien de peint : la zone sera retirée.';
      return n ? `Zone personnelle, ${n}\u00a0m².` : e.id === undefined ? 'Peins avec le doigt ce qui sera à une seule personne. Deux doigts bougent la carte.' : 'Plus rien de peint : la zone sera retirée.';
    }
    if (!e.zone) return this.peintes.size ? 'C’est trop grand pour une seule zone : efface un peu.' : 'Peins avec le doigt où ce travail se fait. Deux doigts bougent la carte.';
    const n = this.combien;
    return `${this.peintes.size}\u00a0m² peints. ${n ? `${n} chose${n > 1 ? 's' : ''} à y faire.` : 'Rien à y faire pour le moment.'}`;
  }
  /** Des ordres attendent que la personne les entende. */
  get attend(): boolean {
    return !!this.qui && !!gens(this.s.partie.etat).find((g) => g.id === this.qui)?.enAttente;
  }
  valider(): void {
    const e = this.enCours;
    if (e?.genre === 'terre') {
      if (!this.peintes.size && e.id === undefined) return;
      if (e.sorte === 'commune' || !this.peintes.size || e.prix) return this.garderTerre(e);
      if (e.sorte !== 'personnelle') {
        const { etat } = this.s.partie;
        const r = essayerZone(etat, e.sorte, [...this.peintes.values()]);
        if (!r) return;
        const deja = lesZones(etat)?.find((z) => z.id === e.id)?.prix;
        this.enCours = { ...e, prix: { valeur: Math.min(r.plafond, e.voulu ?? deja ?? r.conseille), ...r } };
        return void this.s.version++;
      }
      this.enCours = { ...e, qui: true };
      return void this.s.version++;
    }
    this.enCours = null;
    this.s.version++;
    if (e?.genre === 'zone') e.rendre(e.zone);
  }
  /** Renonce ; faux s'il n'y avait rien en cours. */
  quitter(): boolean {
    const e = this.enCours;
    if (!e) return false;
    // « À qui » : Retour ramène au pinceau, rien n'est perdu.
    if (e.genre === 'terre' && e.qui) { this.enCours = { ...e, qui: false }; this.s.version++; return true; }
    if (e.genre === 'terre' && e.prix) { const { prix, ...peinte } = e; this.enCours = { ...peinte, ...(prix.valeur !== prix.conseille && { voulu: prix.valeur }) }; this.s.version++; return true; }
    if (e.genre === 'terre') { this.finirTerre(e, false); return true; }
    this.enCours = null;
    this.s.version++;
    if (e.genre === 'zone') e.rendre(null);
    if (e.genre === 'carte') e.rendre();
    return true;
  }
  /** Le joueur est passé à autre chose : rien ne se rouvre. */
  oublier(): void {
    if (this.terre) this.s.partie.reprendre();
    this.enCours = null;
  }
  /** Celui à qui l'on parle s'en va, ou n'est plus à son service. */
  suivre(): void {
    if (this.qui && gens(this.s.partie.etat).find((g) => g.id === this.qui)?.statut !== 'solde') {
      this.enCours = null;
      this.s.version++;
    }
  }

  marques(): Marque[] {
    const e = this.enCours;
    if (e?.genre === 'zone') return [];
    // Le nom de chacun, au milieu de sa zone.
    if (e?.genre === 'terre') return this.lireVoisines(e).flatMap(({ zone: z, peinte }): Marque[] => {
      if (z.sorte === 'commune' || !peinte.acceptees.length) return [];
      const milieu = peinte.acceptees[Math.floor(peinte.acceptees.length / 2)]!;
      const rangee = peinte.acceptees.filter((q) => q.y === milieu.y);
      const c = rangee[Math.floor(rangee.length / 2)]!;
      return [{ style: 'fantome', points: [{ x: c.x + 0.5, y: c.y + 0.5 }], texte: nomDeZone(this.s.partie.etat, z) }];
    });
    const g = this.qui && this.qui !== ID_JOUEUR && gens(this.s.partie.etat).find((x) => x.id === this.qui);
    return g ? [{ style: 'selection', ferme: true, points: Array.from({ length: 24 }, (_, i) => ({ x: g.x + Math.cos((i * Math.PI) / 12) * 0.7, y: g.y + Math.sin((i * Math.PI) / 12) * 0.7 })) }] : [];
  }
}
