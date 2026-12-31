import { LARGEUR_PONT, RAISONS_PONT, traversees } from '../../../modele/tabliers';
import { type ResultatDetaille, casesPinceauSol, peindreSol } from '../../../modele';
import { distance } from '../../../modele/geometrie';
import type { Vec } from '../../../rendu/contrat';
import type { EtatJeu, PontPose } from '../../contrat';
import { ponter } from '../creux';
import type { Session } from '../session';
import type { GesteOutil } from './types';

/**
 * Un pont, tiré d'une rive à l'autre : on glisse, ou l'on touche chaque rive. Il se montre à mesure et n'est commandé qu'avec « Bâtir ». Ce
 * sont les règles du sol peint qui le bâtissent ; ici, on ne peint que ses deux têtes.
 */

/** Ce que le sol dépasse sur chaque rive (m). */
const TETE = 1;
const AU_DESSUS = 'Passe au-dessus de l’eau.';
const largeurs = Array.from({ length: LARGEUR_PONT.max - LARGEUR_PONT.min + 1 }, (_, i) => LARGEUR_PONT.min + i);

export const neufs = (avant: EtatJeu, apres: EtatJeu): PontPose[] => (apres.ponts ?? []).filter((p) => !avant.ponts?.includes(p));
/** Le pont que donnerait ce trait, ou pourquoi il n'y en a pas. */
export function essaiPont(etat: EtatJeu, a: Vec, b: Vec, sol: string, largeur: number): ResultatDetaille {
  const canal = ponter(etat, a, b, sol, largeur);
  if (canal && !canal.ok) return canal;
  const base = canal?.etat ?? etat;
  const t = traversees(base, [a, b]);
  if (t.raison && !t.ponts.length && !canal) return { ok: false, raison: t.raison, ...(t.zone && { zone: t.zone }) };
  const bouts = [...t.ponts.flatMap((p) => [p.a, p.b]), ...neufs(etat, base).flatMap((p) => [p.a, p.b])];
  if (!bouts.length) return { ok: false, raison: AU_DESSUS };
  const l = distance(a, b);
  const u = { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
  const le = (p: Vec): number => (p.x - a.x) * u.x + (p.y - a.y) * u.y;
  const [d, f] = [Math.max(0, Math.min(...bouts.map(le)) - TETE), Math.min(l, Math.max(...bouts.map(le)) + TETE)];
  const trait = [d, f].map((x) => ({ x: a.x + u.x * x, y: a.y + u.y * x }));
  const r = peindreSol(base, casesPinceauSol(base, trait, largeur), sol, { trait, largeur });
  if (!r.ok) return r;
  return neufs(etat, r.etat).length ? r : { ok: false, raison: r.avis ?? RAISONS_PONT.rive };
}

export class PontTire {
  largeur = 2;
  a: Vec | null = null;
  b: Vec | null = null;
  r: ResultatDetaille | null = null;
  constructor(private readonly s: Session, readonly sol: string) {}

  get bon(): boolean {
    return !!this.r?.ok;
  }
  /** Longueur du ou des ponts que l'on aurait (m). */
  get longueur(): number {
    const { r } = this;
    return r?.ok ? neufs(this.s.partie.etat, r.etat).reduce((n, p) => n + distance(p.a, p.b), 0) : 0;
  }
  largeurSuivante(): void {
    this.largeur = largeurs[(largeurs.indexOf(this.largeur) + 1) % largeurs.length]!;
    this.montrer();
  }
  private montrer(): void {
    const { s, a, b } = this;
    s.version++;
    this.r = a && b && distance(a, b) > 0.5 ? essaiPont(s.partie.etat, a, b, this.sol, this.largeur) : null;
    const { r } = this;
    s.guides = { cible: null, marques: [...(a && b ? [{ style: r && !r.ok ? 'erreur' as const : 'aimant' as const, points: [a, b] }] : []), ...[a, b].flatMap((p) => (p ? [{ style: 'poignee' as const, points: [p] }] : []))], ...(r?.ok && { apercu: r.etat }) };
    if (r && !r.ok) s.avis(r.raison, 'limite');
  }
  /** Une rive, puis l'autre ; une troisième fois, on recommence. */
  toucher(p: Vec): void {
    if (this.a && !this.b) this.b = p;
    else [this.a, this.b] = [p, null];
    this.montrer();
  }
  geste(depart: Vec): GesteOutil {
    const { s } = this;
    const avant = [this.a, this.b] as const;
    this.a = s.camera.versMonde(depart);
    this.b = null;
    return {
      defile: true, auDeuxieme: 'annuler',
      bouger: (doigt) => { this.b = s.camera.versMonde(doigt); this.montrer(); },
      finir: () => {},
      annuler: () => { [this.a, this.b] = avant; this.montrer(); },
    };
  }
  /** Annuler, en haut : le trait s'efface. */
  effacer(): boolean {
    if (!this.a) return false;
    this.a = this.b = null;
    this.montrer();
    return true;
  }
  batir(): boolean {
    const { s, a, b } = this;
    const r = a && b && essaiPont(s.partie.etat, a, b, this.sol, this.largeur);
    s.guides = { marques: [] };
    if (!r || !s.appliquer(r, false)) return false;
    [this.a, this.b, this.r] = [null, null, null];
    return true;
  }
}
