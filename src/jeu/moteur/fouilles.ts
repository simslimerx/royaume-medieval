import { eauxCreusees, filons, roche } from '../../simulation';
import { vueDesEaux } from '../../rendu/terrain';
import type { Vec } from '../../rendu/contrat';
import type { EtatJeu } from '../contrat';
import type { Fouilles } from './fouilles-dessin';

/**
 * Ce que les gens ont creusé : canaux et remblais, carrières, mines et demeures. Rien de tout cela ne change la carte : le dessin seul
 * la retouche, tuile par tuile. Null tant qu'il n'y a rien.
 */

/** Dans `Affichage.toitsOuverts`, à côté des maisons : la montagne tout entière. Le nom d'une demeure l'ouvre aussi. */
export const MONTAGNE = 'montagne';

let numero = 0;
const AUCUN: Fouilles['filons'] = [];
export class Fouille {
  vue: Fouilles | null = null;
  private lu: { montagne: unknown; filons: Fouilles['filons'] } = { montagne: null, filons: [] };
  private dedans: { de: unknown; cases: Set<string> } = { de: null, cases: new Set() };

  /** Relit ; vrai si le dessin a changé. `joueur` : où il est, car il ouvre la montagne en y entrant. */
  suivre(etat: EtatJeu, ouverts: readonly string[], joueur: Vec | undefined): boolean {
    const s = etat.simulation;
    const creuse = s?.terrassement ? eauxCreusees(etat) : null;
    const eaux = creuse && (creuse.canaux.length || creuse.fosses.length || creuse.remblais.length || creuse.enCours.length) ? vueDesEaux(creuse, s!.pas) : null;
    const mine = s?.montagne ? roche(etat) : null;
    if (mine && this.lu.montagne !== s!.montagne) this.lu = { montagne: s!.montagne, filons: filons(etat) };
    if (mine !== this.dedans.de) this.dedans = { de: mine, cases: new Set(mine ? [...mine.galeries, ...mine.demeures.flatMap((d) => d.cases)].map((c) => `${c.x},${c.y}`) : []) };
    const ouvert = !!mine && (ouverts.includes(MONTAGNE) || mine.demeures.some((d) => ouverts.includes(d.id)) || (!!joueur && this.sous(joueur)));
    const v = this.vue;
    if (!eaux && !mine) {
      this.vue = null;
      return v !== null;
    }
    const vus = mine ? this.lu.filons : AUCUN;
    if (v && v.eaux === eaux && v.roche === mine && v.ouvert === ouvert && v.filons === vus) return false;
    this.vue = { no: ++numero, eaux, roche: mine, filons: vus, ouvert };
    return true;
  }

  /** Dans une galerie ou une demeure creusée. */
  sous(p: Vec): boolean {
    return this.dedans.cases.size > 0 && this.dedans.cases.has(`${Math.floor(p.x)},${Math.floor(p.y)}`);
  }
  /** La montagne le cache. */
  cache(p: Vec): boolean {
    return !this.vue?.ouvert && this.sous(p);
  }
}
