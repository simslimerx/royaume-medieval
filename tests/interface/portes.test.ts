import { beforeEach, describe, expect, it, vi } from 'vitest';
import { contexte } from '../../src/jeu/interface/actions';
import { Partie, lireInstantane } from '../../src/jeu/interface/magasin';
import { ECHELLE_PORTE } from '../../src/jeu/interface/outils/regarder';
import { barrerPorte, battantDe, battantsDe, ouvrirBattant, planToutFait, poserPlan, versMonde } from '../../src/modele';
import type { Session } from '../../src/jeu/interface/session';
import { telephone } from './outils';

/** Une chaumière d'une pièce : une porte en bas, deux fenêtres à volets. */
function chaumiere() {
  const t = telephone();
  const { s } = t;
  const r = poserPlan(s.partie.etat, planToutFait('chaumiere_simple')!, { x: 10, y: 9 });
  if (!r.ok) throw new Error(r.raison);
  s.partie.valider(r.etat);
  s.partie.reglerHeure(12);
  const m = s.partie.etat.maisons[0]!;
  const ou = (type: 'porte' | 'fenetre'): { id: string; x: number; y: number } => {
    const o = m.ouvertures.find((x) => x.type === type)!;
    const c = m.pieces[0]!.contour;
    const [a, b] = [c[o.cote]!, c[(o.cote + 1) % c.length]!];
    return { id: o.id, ...versMonde(m, { x: a.x + (b.x - a.x) * o.position, y: a.y + (b.y - a.y) * o.position }) };
  };
  return { ...t, porte: ou('porte'), fenetre: ou('fenetre'), lire: (id: string) => battantDe(s.partie.etat, id)! };
}
let t: ReturnType<typeof chaumiere>;
beforeEach(() => { t = chaumiere(); });
const faire = (s: Session, id: string): void => { contexte(s).actions.find((a) => a.id === id)!.faire(); };

describe('en Regarder', () => {
  it('toucher la porte l’ouvre puis la ferme, toit fermé ou ouvert, sans toucher au toit ni à Annuler', () => {
    const pas = t.pas();
    const avant = t.s.partie.version;
    t.toucher(t.porte.x, t.porte.y);
    expect(t.lire(t.porte.id).ouverte).toBe(true);
    expect(t.s.toits.size).toBe(0);
    expect(t.s.partie.version).toBeGreaterThan(avant);
    t.s.annuler();
    t.s.refaire();
    expect(t.lire(t.porte.id).ouverte).toBe(true);
    expect(t.pas()).toBe(pas);
    t.s.basculerTousToits();
    t.toucher(t.porte.x, t.porte.y + 0.2);
    expect(t.lire(t.porte.id).ouverte).toBe(false);
    expect(t.s.toits.size).toBe(1);
  });
  it('les volets aussi ; le reste de la maison ouvre le toit', () => {
    t.toucher(t.fenetre.x, t.fenetre.y);
    expect(t.lire(t.fenetre.id).ouverte).toBe(false);
    t.toucher(t.fenetre.x, t.fenetre.y);
    expect(t.lire(t.fenetre.id).ouverte).toBe(true);
    expect(t.s.toits.size).toBe(0);
    t.toucher(10, 9);
    expect(t.s.toits.size).toBe(1);
  });
  it('de loin, la porte est trop petite : le toucher va au toit', () => {
    const { camera } = t.s;
    camera.tailler(320, 600, { haut: 52, bas: 64, gauche: 0, droite: 0 });
    camera.recadrerTerrain(false);
    expect(camera.vue.echelle).toBeLessThan(ECHELLE_PORTE);
    t.toucher(t.porte.x, t.porte.y);
    expect(t.lire(t.porte.id).ouverte).toBe(false);
    expect(t.s.toits.size).toBe(1);
  });
  it('barrée la nuit, elle se débarre et s’ouvre du même geste', () => {
    t.s.partie.reglerHeure(23);
    expect(t.lire(t.porte.id).barree).toBe(true);
    t.toucher(t.porte.x, t.porte.y);
    expect(t.lire(t.porte.id)).toMatchObject({ ouverte: true, barree: false });
    expect(t.s.message?.texte).toBe('Porte débarrée et ouverte.');
  });
  it('double-clic : la porte redevient comme avant, et se choisit en Bâtir', () => {
    t.s.partie.vivre((() => { const r = barrerPorte(t.s.partie.etat, t.porte.id); if (!r.ok) throw new Error(r.raison); return r.etat; })());
    t.s.souris = true;
    const p = t.px(t.porte.x, t.porte.y);
    t.passer(2000);
    for (const id of [70, 71]) { t.gestes.poser(id, p.x, p.y); t.gestes.lever(id); t.passer(90); }
    expect(t.lire(t.porte.id)).toMatchObject({ ouverte: false, barree: true });
    expect([t.s.outil, t.s.selection.cible]).toEqual(['batir', { genre: 'ouverture', maisonId: t.s.partie.etat.maisons[0]!.id, ouvertureId: t.porte.id }]);
  });
});

describe('en Bâtir', () => {
  it('barrer et débarrer la porte choisie, hors d’Annuler', () => {
    const { s } = t;
    const pas = t.pas();
    s.changerOnglet('batir');
    s.selection.choisir({ genre: 'ouverture', maisonId: s.partie.etat.maisons[0]!.id, ouvertureId: t.porte.id });
    faire(s, 'barrer');
    expect(t.lire(t.porte.id).barree).toBe(true);
    expect(contexte(s).actions.find((a) => a.id === 'barrer')!.libelle).toBe('Débarrer');
    faire(s, 'barrer');
    expect(t.lire(t.porte.id).barree).toBe(false);
    expect(t.pas()).toBe(pas);
    s.selection.choisir({ genre: 'ouverture', maisonId: s.partie.etat.maisons[0]!.id, ouvertureId: t.fenetre.id });
    expect(contexte(s).actions.map((a) => a.id)).not.toContain('barrer');
  });
});

describe('sauvegarde', () => {
  it('une porte ouverte est enregistrée aussitôt, et se retrouve', () => {
    const sauver = vi.fn(async () => true);
    const p = new Partie(t.s.partie.etat, { partie: { sauver, finir: async () => true, support: () => 'indexedDB' }, plans: { sauver: async () => true, finir: async () => true } });
    const r = ouvrirBattant(p.etat, t.porte.id);
    if (!r.ok) throw new Error(r.raison);
    p.vivre(r.etat);
    expect(sauver).toHaveBeenCalledTimes(1);
    expect(p.peutAnnuler).toBe(false);
    const relu = lireInstantane(p.instantane())!.etat;
    expect(battantsDe(relu, relu.maisons[0]!).find((b) => b.ouvertureId === t.porte.id)!.ouverte).toBe(true);
  });
  it('une porte ouverte pendant un geste n’est pas refermée par sa validation', () => {
    const { partie } = t.s;
    const base = partie.etat;
    const pose = poserPlan(base, planToutFait('chaumiere_simple')!, { x: 4, y: 16 });
    const r = ouvrirBattant(base, t.porte.id);
    if (!pose.ok || !r.ok) throw new Error('préparation');
    partie.vivre(r.etat);
    partie.valider(pose.etat, base);
    expect(partie.etat.maisons).toHaveLength(2);
    expect(t.lire(t.porte.id).ouverte).toBe(true);
  });
});
