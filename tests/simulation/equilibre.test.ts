import { describe, expect, it } from 'vitest';

import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { type Annee, bonJoueur, brancher, depart, jouer, nouvelle, ok, suiveur } from './joueur';
import { verifierComptes } from './verifier';

brancher();
const DEBUT_HIVER = 38;

describe('la première année', () => {
  it.each(Array.from({ length: 16 }, (_, i) => i + 1))('seul mais prévoyant, le joueur la passe : avec les seuls gestes de l’écran : une hutte, un toit, un feu, assez à manger (pays %i)', { timeout: 180_000 }, (graine) => {
    const a = jouer(nouvelle(graine), 60, bonJoueur());
    verifierComptes(a.etat);
    // Une hutte la première semaine, la cabane et son feu bien avant l'hiver.
    expect(a.jourHutte).not.toBeNull();
    expect(a.jourHutte!).toBeLessThan(7);
    expect(a.jourAbri).not.toBeNull();
    expect(a.jourAbri!).toBeLessThan(DEBUT_HIVER - 8);
    expect(a.jourFoyer).not.toBeNull();
    expect(a.jourFoyer!).toBeLessThan(DEBUT_HIVER - 2);
    expect(a.santeMin).toBeGreaterThan(0.6);
    // Au printemps suivant, il est debout et ses champs sont semés.
    expect(a.etat.simulation!.personnes[0]!.sante).toBeGreaterThan(0.9);
    expect(S.champs(a.etat).some((c) => c.phase === 'pousse' || c.phase === 'mure' || c.friche?.de === 'moisson')).toBe(true);
  });

  it('celui qui ne fait rien est prévenu à temps, à chaque fois avec la cause', { timeout: 180_000 }, () => {
    const a = jouer(nouvelle(1), 44, (e) => e);
    const jour = (id: string): number => a.alertes.get(id)?.jour ?? Infinity;
    expect(jour('oisif')).toBe(0);
    // La nourriture : plusieurs jours avant la faim, elle-même avant l'affaiblissement.
    expect(jour('nourriture')).toBeLessThanOrEqual(jour('faim:joueur') - 5);
    expect(jour('faim:joueur')).toBeLessThanOrEqual(jour('sante:joueur'));
    expect(a.alertes.get('sante:joueur')!.phrase).toMatch(/La cause : la faim\.$/);
    // L'hiver : au moins dix jours avant.
    expect(jour('toit')).toBeLessThanOrEqual(DEBUT_HIVER - 10);
    expect(a.etat.simulation!.personnes).toHaveLength(1);
  });
});

/** Le bon joueur, quand clore et paver se paient : une fois son feu allumé, un chemin de terre et une clôture à portail ; il n'y envoie son personnage que si le jeu ne l'alerte pas sur ses vivres. */
function batisseur(faits: Map<string, number>, bon = bonJoueur(), pret = (a: Annee): boolean => a.jourFoyer !== null, taille = 8): (e: EtatJeu, a: Annee) => EtatJeu {
  let cloture = '';
  return (e0, a) => {
    let e = bon(e0, a);
    const jour = Math.floor(M.jourDe(e));
    const d = M.carteDe(e)!.depart;
    const essayer = (r: { ok: boolean; etat?: EtatJeu }): boolean => (r.ok ? ((e = r.etat!), true) : false);
    if (!cloture && pret(a)) {
      const [x, y] = [d.x + (taille > 8 ? 7.5 : 12.5), d.y + 23.5];
      e = ok(M.creerTraceObjet(e, { type: 'cloture_piquets', points: [{ x, y }, { x: x + taille, y }, { x: x + taille, y: y + taille }, { x, y: y + taille }], ferme: true })).etat;
      cloture = e.traces.at(-1)!.id;
      e = ok(M.poserPortail(e, { traceId: cloture, ou: { x: x + 4, y } })).etat;
      e = ok(M.peindreSol(e, M.casesPinceauSol(e, [{ x: d.x + 25.5, y: d.y + 18 }, { x: d.x + 17, y: d.y + 22.5 }], 1), 'terre_battue')).etat;
      return e;
    }
    if (!cloture) return e;
    if (!faits.has('cloture') && !S.troncons(e, cloture)) faits.set('cloture', jour);
    if (!faits.has('chemin') && !S.solsDehors(e)) faits.set('chemin', jour);
    const hiver = M.climatDe(e).saison === 'hiver';
    const calme = !S.alertes(e).some((x) => x.niveau === 'grave' || (!hiver && (x.id === 'provisions' || x.id === 'nourriture'))) && S.joursDeNourriture(e) >= (hiver ? 3 : 8);
    const c = calme ? S.chantiers(e).find((x) => x.ouvrage && !x.raison) : undefined;
    if (c && !e.simulation!.personnes[0]!.ordres.some((o) => o.cle === `c:${c.id}`)) essayer(S.ordonner(e, S.ID_JOUEUR, { genre: 'chantier', chantierId: c.id }, { file: false }));
    return e;
  };
}
describe('quand clore et paver sont du travail', () => {
  it.each([1, 2, 3, 5, 10, 12, 27, 30])('un débutant y arrive sans y laisser sa santé, deux années de suite (pays %i)', { timeout: 300_000 }, (graine) => {
    const faits = new Map<string, number>();
    const agir = batisseur(faits);
    const un = jouer(ok(S.activerMobilier(ok(S.activerOuvrages(nouvelle(graine))).etat)).etat, 48, agir);
    expect(un.jourAbri!).toBeLessThan(DEBUT_HIVER - 8);
    expect(un.santeMin).toBeGreaterThan(0.6);
    expect(faits.get('chemin')).toBeLessThan(48);
    const deux = jouer(un.etat, 48, agir);
    expect(deux.santeMin).toBeGreaterThan(0.6);
    expect(faits.get('cloture')).toBeLessThan(75);
    verifierComptes(deux.etat);
  });
  it.each([4, 14, 21, 37])('arrivé en caravane, il clôt son champ dès la première semaine, puis fait un chemin ; deux hivers en santé (pays %i)', { timeout: 300_000 }, (graine) => {
    const faits = new Map<string, number>();
    const agir = batisseur(faits, suiveur(), (a) => a.jourAbri !== null, 11);
    const un = jouer(ok(S.activerMobilier(ok(S.activerOuvrages(depart(graine))).etat)).etat, 48, agir);
    expect(un.santeMin).toBeGreaterThan(0.85);
    expect(faits.get('cloture')).toBeLessThan(10);
    // Le chemin attend parfois que les vivres soient remontés : c'est ce joueur-là qui le veut.
    expect(faits.get('chemin')).toBeLessThan(25);
    const deux = jouer(un.etat, 48, agir);
    expect(deux.santeMin).toBeGreaterThan(0.85);
    verifierComptes(deux.etat);
  });
});
