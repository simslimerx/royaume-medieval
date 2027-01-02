import { RAISONS_ETAGE, casesDuBalcon, peutPorterUnSol } from '../../../modele/chantier-etages';
import { estCommence, etageDe } from '../../../modele/etages-maison';
import { refusIci } from '../../../modele/sous-sol-terrain';
import { pourraitPorter } from '../../../modele/balcon-pose';
import { SOLS } from '../../../donnees/materiaux';
import { type Case, type DevisSol, PINCEAUX_SOL, RAISONS_PONT, RAISONS_SOL, type ResultatDetaille, casesPinceauSol, devisSol, gommerSol, peindreSol, remplirSol, solPeintEn } from '../../../modele';
import type { Vec } from '../../../rendu/contrat';
import { COTE_DALLE, type EtatJeu } from '../../contrat';
import { ponter } from '../creux';
import { champsSous } from '../lectures';
import type { Session } from '../session';
import type { GesteOutil } from './types';

/**
 * L'outil Sol : le doigt peint ou gomme, dedans comme dehors, et le pinceau s'arrête aux murs ; un trait, un pas d'annulation. Remplir
 * couvre une cour fermée, ou change tout le sol d'une pièce. Toucher point par point peint un chemin droit : c'est `tracer.ts`. Peindre
 * d'une rive à l'autre bâtit un pont. Aucun élément de page ici : `calque.ts` montre le trait en cours.
 */

export type ModeSol = 'peindre' | 'gommer' | 'remplir';
export const MODES_SOL: readonly ModeSol[] = ['peindre', 'gommer', 'remplir'];

/** Temps gardé au plus à un trait fini, si le moteur n'arrive pas à être prêt (ms). */
const RESTE_MAX = 3000;

/** Un trait plus court, interrompu par un deuxième doigt, était le début d'un zoom (px). */
const TRAIT_VOULU = 70;

const nombre = (n: number): string => n.toLocaleString('fr-FR', { maximumFractionDigits: 1 }).replace(/\u202f/g, '\u00a0');
/** Ce que donnerait le trait : une liste de mesures. Le prix (`devis.cout.total`) s'y ajoutera quand l'argent existera. */
export const mesuresSol = (d: Pick<DevisSol, 'surface' | 'ponts' | 'portails' | 'passages'>): string[] => [`${nombre(d.surface)}\u00a0m²`, ...(d.ponts?.length ? ['un pont'] : []), ...(d.portails ? ['un portail'] : []), ...(d.passages ? ['un passage'] : [])];

export class Brosse {
  mode: ModeSol = 'peindre';
  largeur: (typeof PINCEAUX_SOL)[number] = 1;
  /** Dernier sol choisi. */
  sol = 'gravier';
  /** Où se trouve le pinceau (m) : sous le doigt qui peint, ou sous la souris. */
  ici: Vec | null = null;
  /** Ce que donnerait le trait en cours, ou null s'il n'y en a pas. */
  devis: DevisSol | null = null;
  /** Mètres carrés de champ pris par le dernier trait fini. */
  pris = 0;
  /** Mètres carrés de champ que le trait en cours recouvrirait. */
  champ = 0;
  /** Augmente quand le dessin doit être refait. */
  version = 0;
  /** Traits finis, montrés tels quels tant que le moteur n'a pas peint leur sol : sans eux, l'herbe reviendrait un instant. */
  restes: { mode: ModeSol; sol: string; cases: readonly Case[] }[] = [];
  private attendu: { dallages: unknown; maisons: unknown; fin: number } | null = null;
  private base: EtatJeu | null = null;
  private readonly cases = new Map<string, Case>();
  /** Chemin du doigt : c'est lui qui bâtit les ponts. */
  private trait: Vec[] = [];
  private change = false;
  private repos = 0;

  largeurSuivante(): void {
    this.largeur = PINCEAUX_SOL[(PINCEAUX_SOL.indexOf(this.largeur) + 1) % PINCEAUX_SOL.length]!;
    this.version++;
  }
  /** La souris passe ici, ou s'en va. */
  survoler(p: Vec | null): void {
    if (!p && !this.ici) return;
    this.ici = p;
    this.version++;
  }

  /** À un étage : la case peut-elle porter un sol ? Ce qui dépasse n'est ni montré, ni compté. Null : en bas, tout se peint. */
  private porte: ((p: Vec) => boolean) | null = null;
  /** Rien du trait ne tient : il n'est que dans le vide. */
  get dansLeVide(): boolean {
    return !!this.porte && this.mode === 'peindre' && this.trait.length > 0 && !this.cases.size;
  }
  /** Sous la terre : pourquoi une partie du trait ne se creuse pas. */
  limite: string | null = null;
  commencer(base: EtatJeu, porte: ((p: Vec) => boolean) | null = null): void {
    this.base = base;
    this.porte = porte;
    this.limite = null;
    this.trait = [];
    this.cases.clear();
    this.devis = null;
    this.repos = 0;
  }
  passer(a: Vec, b: Vec): void {
    if (!this.base) return;
    this.ici = b;
    this.trait.push(b);
    for (const c of casesPinceauSol(this.base, [a, b], this.largeur)) if (c.lieu || !this.porte || this.mode !== 'peindre' || this.porte({ x: (c.x + 0.5) * COTE_DALLE, y: (c.y + 0.5) * COTE_DALLE })) this.cases.set(`${c.x},${c.y},${c.lieu ?? ''}`, c);
    this.change = true;
    this.version++;
  }
  /** Refait le devis du trait ; une très grande surface ne le refait pas à chaque image. */
  suivre(dt = Infinity): void {
    this.repos -= dt;
    if (!this.change || !this.base || this.repos > 0) return;
    const debut = performance.now();
    this.change = false;
    this.devis = devisSol(this.base, this.cases.values(), this.mode === 'gommer' ? null : this.sol, this.options);
    this.champ = this.mode === 'peindre' ? champsSous(this.base, this.devis.acceptees.filter((c) => !c.lieu)) : 0;
    this.version++;
    this.repos = (Math.min(200, 4 * (performance.now() - debut)) - 16) / 1000;
  }
  private get options(): { trait: Vec[]; largeur: number } {
    return { trait: this.trait, largeur: this.largeur };
  }
  resultat(): ResultatDetaille | null {
    const { base } = this;
    if (!base) return null;
    const pont = this.mode === 'peindre' && this.trait.length > 1 && !base.carte?.sousTerre ? ponter(base, this.trait[0]!, this.trait.at(-1)!, this.sol, this.largeur) : null;
    if (pont && !pont.ok) return pont;
    return this.mode === 'gommer' ? gommerSol(base, this.cases.values()) : peindreSol(pont?.etat ?? base, this.cases.values(), this.sol, this.options);
  }
  /** Le trait est entré dans la partie : il reste montré. */
  laisser(etat: EtatJeu, cases: readonly Case[], t: number): void {
    this.pris = this.mode === 'peindre' ? champsSous(etat, cases.filter((c) => !c.lieu)) : 0;
    this.restes.push({ mode: this.mode, sol: this.sol, cases });
    this.attendu = { dallages: etat.dallages, maisons: etat.maisons, fin: t + RESTE_MAX };
    this.version++;
  }
  /** Un trait droit vient d'être peint : on le montre lui aussi, là où le sol a vraiment changé. */
  montrerFini(avant: EtatJeu, apres: EtatJeu, trait: readonly Vec[]): void {
    const milieu = (c: Case): Vec => ({ x: (c.x + 0.5) * COTE_DALLE, y: (c.y + 0.5) * COTE_DALLE });
    this.laisser(apres, casesPinceauSol(avant, trait, this.largeur).filter((c) => solPeintEn(apres, milieu(c)) === this.sol && solPeintEn(avant, milieu(c)) !== this.sol), performance.now());
  }
  /** Après chaque dessin du moteur : les traits finis s'en vont dès qu'il est prêt, ou si leur sol a encore changé (Annuler). */
  quitter(etat: EtatJeu, pret: () => boolean, t: number): void {
    const a = this.attendu;
    if (!a || (etat.dallages === a.dallages && etat.maisons === a.maisons && t < a.fin && !pret())) return;
    this.restes = [];
    this.attendu = null;
    this.version++;
  }
  oublier(): void {
    this.base = null;
    this.cases.clear();
    this.devis = null;
    this.change = false;
    this.version++;
  }
}

/**
 * L'avis à montrer. Un trait qui bâtit un pont puis finit sur l'eau porte deux phrases : ce qui est fait passe avant la règle des deux
 * rives, qui ferait croire que rien n'est bâti.
 */
export function avisDuTrait(r: Extract<ResultatDetaille, { ok: true }>, avant: EtatJeu): string {
  const regles: readonly string[] = [...Object.values(RAISONS_PONT), ...Object.values(RAISONS_SOL)];
  const neuf = !!r.etat.ponts?.some((p) => !avant.ponts?.includes(p));
  return (neuf && r.avis && regles.includes(r.avis) ? r.autresAvis?.find((x) => /pont/i.test(x) && !regles.includes(x)) : undefined) ?? r.avis ?? '';
}

/** Applique le résultat d'un trait : un pas d'annulation, une phrase si besoin. */
function appliquer(s: Session, r0: ResultatDetaille, base: EtatJeu): void {
  const r = s.surLePlancher(r0, base);
  if (!r.ok) {
    s.avis(r.raison, 'limite');
    return s.vibrer(22);
  }
  if (s.partie.valider(r.etat, base)) {
    s.trace.noter();
    s.vibrer(8);
  }
  s.avis(avisDuTrait(r, base));
  s.version++;
}

export function toucherSol(s: Session, ecran: Vec): void {
  const { brosse: b } = s;
  if (s.tiroir) s.ouvrir(null);
  const p = s.camera.versMonde(ecran);
  const { etat } = s.partie;
  if (b.mode === 'peindre') return s.trace.toucher(ecran);
  const balcon = b.mode === 'remplir' && s.partie.niveau ? casesDuBalcon(s.partie.reel, s.partie.niveau, p) : [];
  if (balcon.length) return appliquer(s, peindreSol(etat, balcon, b.sol), etat);
  if (b.mode === 'remplir') return appliquer(s, remplirSol(etat, p, b.sol), etat);
  peindreTrait(s, () => b.passer(p, p));
}

/** Un sol peint sur un champ : le joueur le sait tout de suite, pendant qu'il peut encore annuler. */
export function direPris(s: Session): void {
  const { pris } = s.brosse;
  s.brosse.pris = 0;
  if (pris) s.avis(`${nombre(pris)}\u00a0m² de ton champ passent sous ce sol. Annuler les rend.`, 'limite', true);
}

/** Sous la terre, le sol que l'on peint est la zone que l'on creusera : elle s'arrête à son terrain, et loin de l'eau. */
function creusable(s: Session, n: number): (p: Vec) => boolean {
  const { reel } = s.partie;
  const h = (reel.maisons.find((x) => x.id === s.niveaux.maison?.id && etageDe(x, n)) ?? reel.maisons.find((x) => etageDe(x, n)))?.id;
  return (p) => { const non = h === undefined ? RAISONS_ETAGE.dabordSous : refusIci(reel, n, p, h); s.brosse.limite ??= non; return !non; };
}
/** À un étage, où un sol tiendrait. */
const porteur = (s: Session): ((p: Vec) => boolean) | null => { const { niveau: n, reel } = s.partie; const la = s.niveaux.regardee(); if (n < 0) return creusable(s, n); const commence = !!la && estCommence(la, n); return n ? (p) => peutPorterUnSol(reel, n, p) || (!commence && pourraitPorter(reel, n, p)) : null; };
/** Un trait complet : du début au pas d'annulation. */
function peindreTrait(s: Session, passer: () => void): void {
  s.brosse.commencer(s.partie.etat, porteur(s));
  passer();
  conclure(s, s.partie.etat);
}
function conclure(s: Session, base: EtatJeu): void {
  const { brosse: b } = s;
  b.suivre();
  const cases = b.devis?.acceptees ?? [];
  const r: ResultatDetaille | null = b.dansLeVide ? { ok: false, raison: b.limite ?? RAISONS_ETAGE.poteaux } : b.resultat();
  b.oublier();
  // Au doigt, le rond ne reste pas sur la carte.
  if (!s.souris) b.ici = null;
  if (r?.ok && r.etat === base && b.mode === 'gommer') s.avis(RAISONS_SOL.vide);
  else if (r) {
    appliquer(s, r, base);
    if (r.ok && r.etat !== base) {
      b.laisser(s.partie.etat, cases, performance.now());
      direPris(s);
      if (b.limite) s.avis(b.limite, 'limite', true);
    }
  }
}

/** Le doigt glisse : il peint ou gomme. Pour remplir, il n'y a rien à glisser : la carte bouge. */
export function gesteSol(s: Session, depart: Vec): GesteOutil | null {
  const { brosse: b } = s;
  if (s.tiroir) s.ouvrir(null);
  if (b.mode === 'remplir') return null;
  s.trace.terminer();
  const base = s.partie.etat;
  let dernier = s.camera.versMonde(depart);
  let parcouru = 0;
  b.commencer(base, porteur(s));
  b.passer(dernier, dernier);
  return {
    defile: true,
    get auDeuxieme(): 'annuler' | 'finir' {
      return parcouru < TRAIT_VOULU ? 'annuler' : 'finir';
    },
    bouger(doigt) {
      const p = s.camera.versMonde(doigt);
      parcouru += Math.hypot(p.x - dernier.x, p.y - dernier.y) * s.camera.vue.echelle;
      b.passer(dernier, p);
      dernier = p;
    },
    finir: () => conclure(s, base),
    annuler() {
      b.oublier();
      b.ici = null;
    },
  };
}

/** Rond du pinceau dans le monde. */
export function rondBrosse({ ici, largeur, mode }: Brosse): Vec[] {
  if (!ici || mode === 'remplir') return [];
  return Array.from({ length: 28 }, (_, i) => ({ x: ici.x + (Math.cos((i * Math.PI) / 14) * largeur) / 2, y: ici.y + (Math.sin((i * Math.PI) / 14) * largeur) / 2 }));
}

const CONSIGNES: Record<ModeSol, string> = { peindre: 'glisse, ou touche point par point.', gommer: 'Glisse pour effacer ce qui est peint.', remplir: 'touche une pièce ou une cour fermée.' };
/** Ce que dit le bandeau : quoi faire, puis la surface du trait en cours. */
export function consigneSol(b: Brosse, coins = 0): string {
  const nom = SOLS[b.sol]?.nom ?? 'Sol';
  if (coins && !b.devis) return `${nom} : touche le point suivant.`;
  if (!b.devis) return b.mode === 'gommer' ? CONSIGNES.gommer : `${nom} : ${CONSIGNES[b.mode]}`;
  return [b.mode === 'gommer' ? 'À effacer' : nom, ...mesuresSol(b.devis), ...(b.champ ? [`recouvre ${nombre(b.champ)}\u00a0m² de champ`] : [])].join(' · ');
}
