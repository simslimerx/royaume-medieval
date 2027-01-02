import { NOMS_AIMANT, type ResultatDetaille, type SensAimant } from '../../../modele';
import type { Vec } from '../../../rendu/contrat';
import type { Cible, EtatJeu, Marque } from '../../contrat';
import { refuserCreux } from '../creux';
import { enChoisie } from '../selection';
import type { Session } from '../session';
import type { Essai, GesteOutil } from './types';

type Reussi = Extract<ResultatDetaille, { ok: true }> & { maisonId?: string };

export interface OptionsSuivi {
  /** Le geste crée une chose : refusé, il ne laisse rien ; un deuxième doigt l'abandonne. */
  creation?: boolean;
  defile?: boolean;
  /** Le coin, le mur ou l'ouverture qu'on tire reste choisi. */
  garder?: boolean;
  /** Après la validation. `etat` a peut-être été changé, ou non si le geste n'a rien donné. */
  apres?(r: Reussi | null): void;
}

/**
 * Moteur commun de tous les gestes : repart à chaque image de l'état du début, montre l'aperçu, les aimants,
 * le fantôme rouge et la phrase si c'est bloqué, et n'enregistre qu'au lever du doigt.
 */
export class Suivi implements GesteOutil {
  readonly auDeuxieme: 'annuler' | 'finir';
  readonly defile: boolean;
  private retenu: Reussi | null = null;
  private dernier: Essai | null = null;
  private accroche = '';
  private bloque = false;

  constructor(
    private readonly s: Session,
    readonly base: EtatJeu,
    private readonly calcul: (doigt: Vec) => Essai | null,
    private readonly o: OptionsSuivi = {},
  ) {
    this.auDeuxieme = o.creation ? 'annuler' : 'finir';
    this.defile = o.defile ?? true;
  }

  /** Vrai si lever le doigt maintenant changerait quelque chose. */
  get reussi(): boolean {
    return !!this.retenu && this.retenu.etat !== this.base;
  }
  bouger(doigt: Vec): void {
    const e = this.calcul(doigt);
    if (e) this.montrer({ ...e, r: this.s.surLePlancher(refuserCreux(this.base, e.r), this.base) });
  }

  montrer(e: Essai): void {
    const { s, base } = this;
    this.dernier = e;
    const { r } = e;
    if (r.ok) this.retenu = r;
    else if (this.o.creation) this.retenu = null;

    const marques: Marque[] = [...(e.marques ?? [])];
    const gene = !r.ok || !!r.bloque;
    if (gene && !e.discret) {
      for (const points of e.fantomes ?? []) marques.push({ style: 'erreur', points: [...points], ferme: true });
      if (r.zone?.length) marques.push({ style: 'erreur', points: r.zone, ferme: r.zone.length > 2 });
      s.avis(r.ok ? (r.avis ?? '') : r.raison, 'limite');
    } else if (r.ok && r.avis) s.avis(r.avis);
    for (const a of e.aimants ?? []) marques.push({ style: 'aimant', points: a.points });

    const cible: Cible | null | undefined = this.retenu?.cible ?? (this.o.creation ? null : undefined);
    s.guides = { marques, ...(this.retenu && this.retenu.etat !== base && { apercu: this.retenu.etat }), ...(cible !== undefined && { cible }) };

    // Petit coup au doigt quand un aimant prend (la grille ne compte pas) et quand on bute.
    const accroche = (e.aimants ?? []).filter((a) => a.genre !== 'grille').map((a) => a.genre + a.points.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join()).join('|');
    if (accroche && accroche !== this.accroche && !gene) s.vibrer(8);
    this.accroche = accroche;
    const bute = gene && !e.discret;
    if (bute && !this.bloque) s.vibrer(22);
    this.bloque = bute;
  }

  finir(): void {
    const { s, retenu, dernier } = this;
    s.guides = { marques: [] };
    if (retenu && retenu.etat !== this.base) {
      // Il effacerait le nom d'un lieu : rien n'est posé tant que l'on n'a pas dit « Oui ».
      if (!s.partie.valider(retenu.etat, this.base) && s.nommer.aRetenu()) return;
      if (retenu.cible && !this.o.garder) s.selection.choisir(enChoisie(retenu.cible));
      // Un plan de murs libres : le modèle rend son identifiant, pas une cible.
      else if (this.o.creation && retenu.maisonId) s.selection.choisir({ genre: 'maison', maisonId: retenu.maisonId });
      s.selection.revalider(s.partie.etat);
      s.rebondir();
      if (retenu.avis && !retenu.bloque) s.avis(retenu.avis);
      s.trace.demander(retenu);
    } else if (this.o.creation && dernier && !dernier.r.ok) s.avis(dernier.r.raison, 'limite');
    this.o.apres?.(retenu);
  }

  annuler(): void {
    this.s.guides = { marques: [] };
  }
}

/** Largeur du doigt sur le terrain (m) : d'elle dépend l'angle jusqu'où un mur se redresse. */
export const largeurDoigt = (s: Session): number => s.camera.metres(14);

/** Mots des repères : ce que l'aimant a reconnu, sans répéter, deux au plus. */
export const direAimants = (sens: readonly (SensAimant | undefined)[]): string[] => [...new Set(sens.flatMap((x) => (x && x !== 'longueur' ? [NOMS_AIMANT[x]] : [])))].slice(0, 2);
/** Mètres écrits à la française : 3 m, 4,5 m, 2,75 m. */
export const enMetres = (v: number): string => `${String(Math.round(v * 20) / 20).replace('.', ',')} m`;
export const enDegres = (a: number): string => `${((Math.round((a * 180) / Math.PI) % 360) + 360) % 360}°`;
