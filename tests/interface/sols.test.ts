import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { contexte } from '../../src/jeu/interface/actions';
import { consigneSol } from '../../src/jeu/interface/outils/brosse';
import { SANS_SOL, solPeintEn } from '../../src/modele';
import { telephone } from './outils';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

type Tel = ReturnType<typeof telephone>;
const faire = (t: Tel, id: string): void => {
  const a = contexte(t.s).actions.find((x) => x.id === id);
  if (!a) throw new Error(`pas de bouton ${id} : ${contexte(t.s).actions.map((x) => x.id).join()}`);
  a.faire();
};
const etat = (t: Tel) => t.s.partie.etat;
const sol = (t: Tel, x: number, y: number) => solPeintEn(etat(t), { x, y });
/** Un petit coup de pinceau : un seul toucher poserait le premier point d'un chemin. */
const tache = (t: Tel, x: number, y: number) => t.glisser([[x - 0.25, y], [x + 0.25, y]]);
const outil = (t = telephone()) => {
  t.s.prendreSol();
  return t;
};

describe('peindre dehors', () => {
  it('un trait peint montre sa surface, et fait un seul pas', () => {
    const t = outil();
    expect([t.s.main, t.s.tiroir]).toEqual([{ genre: 'sol' }, null]);
    t.glisser([[4, 5], [9, 5], [9, 9]], () => {
      t.s.avancer(0.05);
      expect(t.s.brosse.devis!.surface).toBeGreaterThan(8);
      expect(consigneSol(t.s.brosse)).toMatch(/^Gravier · [\d,]+.m²$/);
      expect(etat(t).dallages).toBeUndefined();
    });
    expect([sol(t, 6, 5), sol(t, 9, 8), sol(t, 6, 8), t.s.tiroir, t.s.brosse.devis]).toEqual(['gravier', 'gravier', null, null, null]);
    expect(t.pas()).toBe(1);
    t.s.annuler();
    expect(sol(t, 6, 5)).toBeNull();
    t.s.refaire();
    expect(sol(t, 6, 5)).toBe('gravier');
  });

  it('gommer efface, et le dit quand il n’y a rien', () => {
    const t = outil();
    t.glisser([[4, 5], [9, 5]]);
    faire(t, 'gommer');
    t.glisser([[7, 5], [9, 5]]);
    expect([sol(t, 5, 5), sol(t, 8, 5)]).toEqual(['gravier', null]);
    const pas = t.pas();
    t.toucher(8, 12);
    expect([t.s.message?.texte, t.pas()]).toEqual(['Il n’y a pas de sol peint ici.', pas]);
  });

  it('la largeur du pinceau change, et la matière remplace l’autre', () => {
    const t = outil();
    tache(t, 8, 8);
    while (t.s.brosse.largeur !== 4) faire(t, 'largeur-sol');
    t.s.brosse.sol = 'paves';
    tache(t, 8, 8);
    expect([sol(t, 8, 8), sol(t, 9.4, 8)]).toEqual(['paves', 'paves']);
  });

  it('remplit une cour fermée par des murets, et refuse une zone ouverte', () => {
    const t = telephone();
    t.s.hauteur = 'muret';
    t.murs([[5, 6], [11, 6], [11, 11], [5, 11], [5, 6]]);
    t.bati();
    outil(t);
    faire(t, 'remplir');
    t.toucher(8, 8);
    expect([sol(t, 5.5, 6.5), sol(t, 10.5, 10.5), sol(t, 12, 8)]).toEqual(['gravier', 'gravier', null]);
    t.toucher(14, 14);
    expect([t.s.message?.texte, t.s.message?.ton, sol(t, 14, 14)]).toEqual(['Cette zone n’est pas fermée.', 'limite', null]);
    // Glisser ne peint pas : c'est la carte qui bouge.
    const { cx } = t.s.camera.vue;
    t.glisser([[14, 14], [12, 14]]);
    expect(t.s.camera.vue.cx).toBeGreaterThan(cx);
  });

  it('deux doigts bougent la carte sans rien peindre', () => {
    const t = outil();
    t.deux({ x: 195, y: 400 }, 0, 1.5);
    expect(etat(t).dallages).toBeUndefined();
  });
});

describe('dedans', () => {
  const chezMoi = () => {
    const t = telephone();
    t.piece(6, 7, 11, 11);
    return outil(t);
  };
  const fond = (t: Tel) => etat(t).maisons[0]!.pieces[0]!.sol;
  it('le doigt peint une partie de la pièce ; son sol de base ne change pas ; gommer le rend', () => {
    const t = chezMoi();
    const base = fond(t);
    t.s.brosse.sol = 'parquet';
    t.glisser([[7, 8], [10, 8]], () => {
      t.s.avancer(0.05);
      expect(t.s.brosse.devis!.surface).toBeGreaterThan(2);
      expect(t.s.brosse.devis!.refusees).toHaveLength(0);
    });
    expect([sol(t, 8.2, 8.2), sol(t, 8.2, 10), fond(t), etat(t).dallages]).toEqual(['parquet', null, base, undefined]);
    expect(t.s.message).toBeNull();
    const pas = t.pas();
    faire(t, 'gommer');
    t.toucher(8.2, 8.2);
    expect([sol(t, 8.2, 8.2), sol(t, 9.7, 8.2), t.pas()]).toEqual([null, 'parquet', pas + 1]);
  });
  it('le pinceau s’arrête aux murs, mais un trait peut passer de la pièce au dehors', () => {
    const t = chezMoi();
    t.s.brosse.largeur = 4;
    tache(t, 10.2, 9);
    expect([sol(t, 10.2, 9), sol(t, 11.7, 9), etat(t).dallages]).toEqual(['gravier', null, undefined]);
    t.s.annuler();
    t.s.brosse.largeur = 1;
    t.glisser([[13, 9], [9, 9]]);
    expect([sol(t, 12.5, 9), sol(t, 9.5, 9), sol(t, 7, 9)]).toEqual(['gravier', 'gravier', null]);
  });
  it('remplir change tout le sol de la pièce et retire ce qui était peint dessus', () => {
    const t = chezMoi();
    tache(t, 8, 9);
    t.s.brosse.sol = 'brique';
    faire(t, 'remplir');
    t.toucher(9.5, 10);
    expect([fond(t), sol(t, 8, 9), etat(t).dallages]).toEqual(['brique', null, undefined]);
  });
});

describe('poteaux', () => {
  const halle = () => {
    const t = telephone();
    t.s.hauteur = 'poteaux';
    t.murs([[5, 6], [12, 6], [12, 11], [5, 11], [5, 6]]);
    return t;
  };
  it('une forme en poteaux devient une halle, sans proposer de porte', () => {
    const t = halle();
    expect([t.s.message?.texte, t.s.trace.questions.length]).toEqual(['Ta halle est couverte.', 0]);
    expect(etat(t).maisons[0]!.pieces[0]!.sol).toBe(SANS_SOL);
    t.bati();
    t.toucher(8, 8);
    expect(contexte(t.s).titre).toBe('Halle');
    expect(contexte(t.s).actions.map((a) => a.id)).not.toContain('porte');
  });
  it('dessous, on pose et on peint comme dehors ; un arbre n’y va pas', () => {
    const t = halle();
    t.bati();
    outil(t);
    tache(t, 8, 8);
    expect(sol(t, 8, 8)).toBe('gravier');
    t.bati();
    t.s.changerOutil('jardin');
    t.s.prendre({ genre: 'exterieur', type: 'etal', modele: 0 });
    t.toucher(10, 9);
    expect(etat(t).exterieurs).toHaveLength(1);
    t.s.prendre({ genre: 'exterieur', type: 'chene', modele: 0 });
    t.toucher(6.5, 9.5);
    expect(etat(t).exterieurs).toHaveLength(1);
  });
  it('une galerie contre la maison, et un côté de halle fermé en mur puis rouvert', () => {
    const t = telephone();
    t.piece(6, 7, 11, 11);
    t.s.hauteur = 'poteaux';
    t.murs([[6, 11], [6, 13], [11, 13], [11, 11]]);
    expect([t.s.message?.texte, etat(t).maisons.length, t.s.trace.questions.length]).toEqual(['Cet abri est couvert.', 1, 0]);
    t.bati();
    t.toucher(8.5, 13);
    expect(contexte(t.s)).toMatchObject({ titre: 'Poteaux', sous: '5 m' });
    faire(t, 'en-plein');
    expect(contexte(t.s)).toMatchObject({ titre: 'Murs de bois', sous: '5 m' });
    faire(t, 'en-poteaux');
    t.s.passerEnMaison();
    t.s.selection.choisir({ genre: 'maison', maisonId: etat(t).maisons[0]!.id });
    expect(contexte(t.s).titre).toBe('Maison, 1 pièce et un abri');
  });
});

describe('le trait fini', () => {
  it('reste montré jusqu’à ce que le moteur soit prêt, ou qu’on annule', () => {
    const t = telephone();
    outil(t);
    const b = t.s.brosse;
    tache(t, 8, 8);
    expect(b.restes.map((r) => [r.sol, r.cases.length > 0])).toEqual([['gravier', true]]);
    const t0 = performance.now();
    b.quitter(etat(t), () => false, t0);
    expect(b.restes).toHaveLength(1);
    b.quitter(etat(t), () => true, t0);
    expect(b.restes).toHaveLength(0);
    tache(t, 12, 8);
    t.s.partie.annuler();
    b.quitter(etat(t), () => false, t0);
    expect(b.restes).toHaveLength(0);
    tache(t, 12, 8);
    b.quitter(etat(t), () => false, t0 + 60000);
    expect(b.restes).toHaveLength(0);
  });
});
