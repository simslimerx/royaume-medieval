import { quoiSous } from '../../modele';
import type { Case } from '../../modele';
import type { Vec } from '../../rendu/contrat';
import type { EtatJeu } from '../contrat';
import { type Fiche, type CibleAgir, PAUSE } from './fiches';
import { estAtelier, estMinerale, ficheMinerale } from './fours';
import { avecLieu } from './lieux';
import { type Alerte, ID_JOUEUR, allerA, creuser, exploiterFilon, faireEffondrer, lancerFournee, lireEtages, lireFours, menerFournee, ordonner, roche } from './lectures';
import { type PointRoche, aNommerDessous, ficheRoche, questionEffondrement } from './mine';
import type { Travail } from './outils/pinceau';
import { Recolte } from './recolte';
import type { Session } from './session';
import type { Offre } from './vivres';

/**
 * Agir, avec les étages de la mine et les fours : `Recolte`, plus ce qui se touche sous terre, les fiches des fours, et les annonces qui ont
 * leur bouton. Réglages éteints, tout passe à `Recolte` sans changement.
 */

/** Une annonce remise à plus tard ne revient pas avant ce délai (s), comme les autres. */
const REDIRE = 300;
const RIEN: Recolte['travaux'] = [];
type Annonce = Offre & { alerte: string; voir?: string };

export class RecolteMinerale extends Recolte {
  private annonce: Annonce | null = null;

  constructor(private readonly session: Session) {
    super(session);
    // Une seule lecture des alertes par seconde : on passe derrière celle de `Recolte`.
    const ecouter = this['ecouter'].bind(this);
    this['ecouter'] = (liste) => this.trier(liste, ecouter);
  }

  private get pays(): EtatJeu {
    return this.session.partie.etat;
  }
  private get allume(): boolean {
    const s = this.pays.simulation;
    return !!s?.fours || !!s?.montagne?.filons;
  }

  // ───────────── Ce que l'on touche ─────────────

  override retenir(p: Vec): void {
    super.retenir(p);
    const la = this['tenu'];
    // Quelqu'un d'un autre étage n'est pas sous le doigt : on ne le voit pas.
    if (la && this.session.etages.lieu && !this.session.etages.montre(la.id)) this['tenu'] = null;
  }
  override sous(p: Vec, portee: number): CibleAgir | null {
    const { etages } = this.session;
    if (this.active && etages.sous(p)) return this.sousTerre(p);
    const c = super.sous(p, portee);
    const cache = !!c && 'personneId' in c && !!etages.lieu && !etages.montre(c.personneId);
    const dessous = cache ? (ficheRoche(this.pays, p) ? { roche: p } : null) : c;
    if (!this.active || !this.pays.simulation!.fours) return dessous;
    // Ce qui se tient devant un four passe avant lui ; la terre qu'il couvre, non.
    if (dessous && !('point' in dessous || 'roche' in dessous || 'parcelleId' in dessous || 'enclosId' in dessous || 'preId' in dessous || 'sauvageId' in dessous)) return dessous;
    // Les feuilles d'un arbre voisin non plus : il faut alors être tout à fait dessus.
    const [o] = quoiSous(this.pays, p, { tolerance: dessous && 'sauvageId' in dessous ? 0 : this.session.camera.metres(6), genres: ['exterieur'] });
    // Le rouet, l'égouttoir et le moule à chandelles, dans une maison au toit ouvert.
    const [f] = quoiSous(this.pays, p, { tolerance: this.session.camera.metres(6), genres: ['meuble'], toitsOuverts: this.session.toitsOuverts() });
    if ((!dessous || 'enclosId' in dessous) && f?.genre === 'meuble' && estMinerale(this.pays, f.meubleId)) return { meubleId: f.meubleId };
    return o?.genre === 'exterieur' && estMinerale(this.pays, o.exterieurId) ? { exterieurId: o.exterieurId } : dessous;
  }
  private sousTerre(p: Vec): CibleAgir | null {
    const { etages, dictee } = this.session;
    if (!dictee.qui) {
      // Son personnage, lui, ne cache ni l'échelle ni le filon où il se tient : ses jauges mènent à lui.
      const tenu = this['tenu'];
      const la = Object.keys(etages.lieu!.ou).filter((id) => id !== ID_JOUEUR && etages.etageDe(id) === etages.n).map((id) => ({ id, ou: this.ouEst(id) }))
        .filter((x) => x.ou && (x.id === tenu?.id || this['touche'](x.ou, p))).sort((a, b) => Math.hypot(a.ou!.x - p.x, a.ou!.y - p.y) - Math.hypot(b.ou!.x - p.x, b.ou!.y - p.y))[0];
      if (la) return { personneId: la.id };
    }
    const ici: PointRoche = { x: p.x, y: p.y, etage: etages.n };
    return ficheRoche(this.pays, ici, dictee.qui ?? ID_JOUEUR) ? { roche: ici } : null;
  }
  /** Sous terre : un filon ou quelqu'un se nomme ; le sol, on y va. */
  aNommer(c: CibleAgir): boolean {
    return 'personneId' in c || ('roche' in c && aNommerDessous(this.pays, c.roche));
  }
  /** Un four, une meule, un parc à minerai : le toucher simple ouvre sa fiche entière. */
  aSaFiche(c: CibleAgir): boolean {
    const id = 'exterieurId' in c ? c.exterieurId : 'meubleId' in c ? c.meubleId : null;
    return id !== null && estMinerale(this.pays, id);
  }
  override nommer(c: CibleAgir, ici: Vec): void {
    if (this.aSaFiche(c)) return this.ouvrir(c, ici);
    super.nommer(c, ici);
  }

  /** Un atelier : tenir le doigt ouvre la même fenêtre que le toucher, sans petit menu. */
  override derouler(c: CibleAgir, ici: Vec, ecran: Vec, modifiable: boolean, tenue = true): boolean {
    const id = 'exterieurId' in c ? c.exterieurId : 'meubleId' in c ? c.meubleId : null;
    if (id === null || !estAtelier(this.pays, id)) return super.derouler(c, ici, ecran, modifiable, tenue);
    this.ouvrir(c, ici);
    this.session.vibrer(12);
    return true;
  }
  override get atelier(): string | null {
    const c = this['cible'];
    const id = c && 'exterieurId' in c ? c.exterieurId : c && 'meubleId' in c ? c.meubleId : null;
    return id !== null && estAtelier(this.pays, id) ? id : null;
  }

  // ───────────── Ce que l'on en dit, et ce que l'on en fait ─────────────

  override lire(): Fiche | null {
    const c = this['cible'];
    const { qui } = this.session.dictee;
    const id = c && 'exterieurId' in c ? c.exterieurId : c && 'meubleId' in c ? c.meubleId : null;
    if (id !== null && estMinerale(this.pays, id)) return avecLieu(this.pays, c!, ficheMinerale(this.pays, id));
    if (c && 'roche' in c && qui && this.session.etages.lieu) {
      const f = ficheRoche(this.pays, c.roche, qui);
      return f && !f.note && !this.pays.horloge.vitesse ? { ...f, note: PAUSE } : f;
    }
    return super.lire();
  }
  override faire(id: string): void {
    const c = this['cible'];
    if (id === 'roche-suite') return this.session.prendreTerre('galerie');
    if (id !== 'effondrer' || !c || !('roche' in c)) return super.faire(id);
    const texte = questionEffondrement(this.pays, c.roche);
    if (texte) this.demander('Faire effondrer cette mine ?', texte, 'Faire effondrer', () => {
      if (this.appliquer(faireEffondrer(this.pays, c.roche)) && !this.session.message) this.session.avis('C’est décidé : il faut quelques heures à l’entrée. Tu peux encore y renoncer.', 'info', true);
    });
  }
  override muette(id: string): boolean {
    // Leur propre phrase, ou la question, suffit.
    return id === 'effondrer' || super.muette(id);
  }
  override creuser(t: Travail, cases: Iterable<Case>): boolean {
    const { etage } = this.session.pinceau;
    if (t !== 'galerie' || etage >= -1) return super.creuser(t, cases);
    const r = creuser(this.pays, 'galerie', cases, 2, etage);
    if (!this.appliquer(r)) return false;
    if (r.ok && !r.avis) this.session.avis('C’est tracé : ton personnage descendra creuser.');
    return true;
  }
  /** On vient d'amener l'écran ici : si quelqu'un, un filon ou un chantier y est sous terre, on passe à son étage. */
  montrerEtage(ou: Vec): void {
    const v = this.pays.simulation?.montagne?.filons ? lireEtages(this.pays) : null;
    if (!v) return;
    const { etages } = this.session;
    const pres = (p: Vec): boolean => Math.hypot(p.x - ou.x, p.y - ou.y) < 0.8;
    const qui = Object.keys(v.ou).find((id) => { const p = this.ouEst(id); return !!p && pres(p); });
    if (qui !== undefined) return etages.suivre(qui);
    const e = v.etages.find((x) => x.filons.some(pres) || x.chantiers.some((c) => c.reste.some((k) => pres({ x: k.x + 0.5, y: k.y + 0.5 }))));
    etages.choisir(e?.n ?? 0);
  }

  // ───────────── Les annonces qui ont leur bouton ─────────────

  override suivre(dt: number): void {
    super.suivre(dt);
    // Au fond, les travaux du dehors ne se marquent pas sur la roche.
    if (this.session.etages.n < -1 && this.travaux.length) this.travaux = RIEN;
  }
  private trier(liste: readonly Alerte[], ecouter: (l: readonly Alerte[]) => void): void {
    if (!this.allume) return ecouter(liste);
    const mienne = this.annonce !== null && this.offre === this.annonce;
    if (mienne) this.offre = null;
    const annonces = liste.flatMap((a) => this.annoncer(a) ?? []);
    const dites = new Set(annonces.map((x) => x.alerte));
    ecouter(liste.filter((a) => !dites.has(a.id)));
    const suivante = annonces.find((x) => this['heure'] - (this['remises'].get(x.cle) ?? -Infinity) > REDIRE) ?? null;
    if (this.offre) return void (this.annonce = null);
    const change = (mienne ? this.annonce : null)?.cle !== suivante?.cle || this.annonce?.texte !== suivante?.texte || this.annonce?.bouton !== suivante?.bouton;
    this.offre = this.annonce = suivante;
    if (change) this.session.version++;
  }
  /** Le bouton qui fait la chose ; null : cette alerte n'est pas d'ici, ou rien ne s'y fait d'un toucher. */
  private annoncer(a: Alerte): Annonce | null {
    const etat = this.pays;
    const base = { cle: a.id, alerte: a.id, texte: a.phrase, ...(a.ou && { ou: a.ou }) };
    const four = /^four_(pret|seul|froid|manque):(.+)$/.exec(a.id);
    if (four) {
      const id = four[2]!;
      const vue = lireFours(etat);
      const objet = vue?.fours.find((f) => f.fournee?.id === id || f.file.some((o) => o.id === id))?.objetId;
      if (four[1] === 'manque') return objet === undefined ? null : { ...base, bouton: 'Voir', voir: objet };
      if (four[1] !== 'froid') {
        const mots = vue?.fours.find((f) => f.objetId === objet)?.mots;
        const dit = four[1] === 'pret' ? (mots ? 'Il va sortir ce qui est prêt.' : 'Il va sortir la fournée.') : 'Il y va.';
        // Il y est déjà : rien à demander.
        if (etat.simulation?.personnes.some((p) => p.ordres.some((o) => o.cle === `d:four/${id}`) || p.activite.cle === `d:four/${id}`)) return null;
        return menerFournee(etat, id).ok ? { ...base, bouton: four[1] === 'pret' ? (mots ? 'Sortir' : 'La sortir') : 'M’en occuper', dit, ordre: (e) => menerFournee(e, id) } : null;
      }
      const meule = vue?.fours.find((f) => f.type === 'meule_charbon' && f.bati && !f.fournee && f.offres.some((o) => o.possible));
      if (meule) return { ...base, bouton: 'Commander du charbon', dit: 'C’est commandé à ta meule à charbon.', ordre: (e) => lancerFournee(e, { objetId: meule.objetId, recette: 'charbon_bois' }) };
      return objet === undefined ? null : { ...base, bouton: 'Voir', voir: objet };
    }
    if (a.id.startsWith('filon:')) {
      const id = `filon/${a.id.slice('filon:'.length)}`;
      return exploiterFilon(etat, ID_JOUEUR, id).ok ? { ...base, bouton: 'L’exploiter', dit: 'Il ira y piocher.', ordre: (e) => exploiterFilon(e, ID_JOUEUR, id) } : null;
    }
    if (a.id === 'effondrement' && a.personneId !== undefined) {
      const { personneId } = a;
      const e = lireEtages(etat)?.effondrement;
      const b = e && [...(roche(etat)?.bouches ?? [])].filter((q) => q.de === 'galerie').sort((p, q) => Math.hypot(p.x - e.x - 0.5, p.y - e.y - 0.5) - Math.hypot(q.x - e.x - 0.5, q.y - e.y - 0.5))[0];
      if (!b) return null;
      const dehors = { x: b.x + Math.cos(b.angle) * 1.5, y: b.y + Math.sin(b.angle) * 1.5 };
      return { ...base, bouton: 'Faire sortir', dit: 'C’est demandé.', ordre: (x) => (personneId === ID_JOUEUR ? allerA(x, dehors) : ordonner(x, personneId, { genre: 'aller', vers: dehors })) };
    }
    return null;
  }
  override repondreOffre(oui: boolean): void {
    const { annonce } = this;
    const voir = oui && annonce !== null && this.offre === annonce ? annonce.voir : undefined;
    super.repondreOffre(oui);
    const ou = voir === undefined ? undefined : this.pays.exterieurs.find((e) => e.id === voir);
    if (!ou) return;
    this.session.camera.approcher({ x0: ou.x - 3, y0: ou.y - 3, x1: ou.x + 3, y1: ou.y + 3 }, 26);
    this.ouvrir({ exterieurId: ou.id }, { x: ou.x, y: ou.y });
  }
}
