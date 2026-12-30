import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as S from '../../src/simulation';
import type { Consigne, IdCulture, Personne } from '../../src/simulation/contrat';
import { nouvellePersonne } from '../../src/simulation/gens';
import { lireSimulation } from '../../src/simulation/sauvegarde';
import { avec, brancher, ok, pret, proches, rallier, rect } from './joueur';
import { verifierComptes } from './verifier';

/** « J'ai dédié mes employés aux champs, mais mon personnage continue d'y aller en priorité. » (le créateur, version 5.075) */
brancher();
const J = S.ID_JOUEUR;
const CHAMPS: Consigne = { travaux: ['recolter', 'semer', 'apporter_graines', 'becher', 'desherber', 'ranger'] };
const lui = (e: EtatJeu, id: string): Personne => e.simulation!.personnes.find((p) => p.id === id)!;
const changer = (e: EtatJeu, id: string, o: Partial<Personne>): EtatJeu => ({ ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((p) => (p.id === id ? { ...p, ...o } : p)) } });
/** Un champ, de quoi manger, des outils pour tous, et tant d'ouvriers ; `arbres` à abattre à côté. */
function village(l: number, h: number, ouvriers: number, o: { consignes?: readonly Consigne[]; arbres?: number; culture?: IdCulture } = {}): EtatJeu {
  const { e: e0, d } = avec(1);
  let e = ok(S.creerChamp(e0, rect(d.x + 8, d.y + 24, l, h), o.culture ?? 'legumes')).etat;
  for (const s of proches(e, 'arbre', o.arbres ?? 0)) e = ok(S.designer(rallier(e, s), { genre: 'abattre', sauvageId: s.id })).etat;
  const s = e.simulation!;
  const plus = { pain: 100, outils: ouvriers + 1, graines_plants: 40 };
  const p = lui(e, J);
  const gens = Array.from({ length: ouvriers }, (_, i) => ({ ...nouvellePersonne({ id: `ouvrier-${i + 1}`, nom: ['Aubin', 'Perrin', 'Colas', 'Josse', 'Lubin'][i]!, statut: 'solde', vocation: 'paysan', metiers: { paysan: 1 }, x: p.x + 1 + i, y: p.y + 1 }), contrat: { salaire: 0, payeJusqua: 1e9, depuis: 0, abrite: 1e9 }, consignes: o.consignes ?? [CHAMPS] }));
  e = { ...e, simulation: { ...s, personnes: [...s.personnes, ...gens], stocks: [...s.stocks, { id: 'essai', genre: 'sol', x: p.x, y: p.y + 2, contenu: plus }], bilan: { ...s.bilan, recolte: { ...s.bilan.recolte, ...plus } } } };
  return pret(e);
}
const champDe = (e: EtatJeu): string => `p:${e.simulation!.parcelles[0]!.id}`;
const auChamp = (e: EtatJeu, i = 0): string[] => { const { id } = e.simulation!.parcelles[i]!; return e.simulation!.personnes.filter((p) => p.activite.cle === `p:${id}` || p.activite.cle === `s:${id}`).map((p) => p.id); };
/** Minute par minute ; `voir` rend vrai pour s'arrêter. */
function suivre(e: EtatJeu, heures: number, voir: (e: EtatJeu) => boolean | void): EtatJeu {
  for (let i = 0; i < heures * 60; i++) if (voir((e = S.avancer(e, 1 / 60)))) break;
  return e;
}
const minutes = (e: EtatJeu, heures: number, qui: string): number => { let n = 0; suivre(e, heures, (x) => void (n += auChamp(x).includes(qui) ? 1 : 0)); return n; };

describe('un champ confié à quelqu’un', { timeout: 120_000 }, () => {
  it('le personnage le lui laisse, et fait autre chose', () => {
    let [arbre, eux] = [0, 0];
    const e = suivre(village(10, 10, 2, { arbres: 12 }), 30, (x) => {
      expect(auChamp(x)).not.toContain(J);
      eux += auChamp(x).length;
      if (S.gens(x).find((g) => g.id === J)!.travail === 'abattre') arbre++;
    });
    expect(arbre).toBeGreaterThan(200);
    expect(eux).toBeGreaterThan(200);
    expect(S.champs(e)[0]!.phase).not.toBe('friche');
    verifierComptes(e);
  });
  it('sans rien d’autre à faire, il y donne la main s’il reste une place', () => {
    expect(minutes(village(10, 10, 1), 24, J)).toBeGreaterThan(60);
  });
  it('personne n’y est dédié : il s’en occupe comme avant', () => {
    expect(minutes(village(10, 10, 1, { consignes: [], arbres: 6 }), 24, J)).toBeGreaterThan(60);
    expect(minutes(village(10, 10, 1, { consignes: [{ travaux: ['abattre'] }], arbres: 6 }), 24, J)).toBeGreaterThan(60);
  });
  it('un ordre direct du joueur l’y envoie, et l’y garde', () => {
    let e = village(10, 10, 2, { arbres: 12 });
    e = ok(S.ordonner(e, J, { genre: 'champ', parcelleId: e.simulation!.parcelles[0]!.id })).etat;
    let n = 0;
    suivre(e, 12, (x) => { if (S.champs(x)[0]!.phase !== 'friche') return true; if (auChamp(x).includes(J)) n++; return false; });
    expect(n).toBeGreaterThan(120);
  });
  it('déjà au champ quand on le confie, il le laisse dans la demi-heure', () => {
    let e = village(10, 10, 1, { consignes: [], arbres: 12 });
    e = suivre(e, 24, (x) => lui(x, J).activite.cle === champDe(x) && lui(x, J).activite.etape === 'faire');
    expect(auChamp(e)).toContain(J);
    e = changer(e, 'ouvrier-1', { consignes: [CHAMPS] });
    e = S.avancer(e, 0.6);
    expect(auChamp(e)).not.toContain(J);
  });
  it('une récolte mûre ne le détourne plus de ses ordres', () => {
    let e = village(10, 10, 1, { arbres: 2 });
    e = { ...e, simulation: { ...e.simulation!, parcelles: e.simulation!.parcelles.map((p) => ({ ...p, phase: 'mure' as const, croissance: 1 })) } };
    e = S.avancer(e, 5);
    const t = e.simulation!.taches[0]!;
    e = ok(S.ordonner(e, J, { genre: 'tache', tacheId: t.id })).etat;
    suivre(e, 4, (x) => void expect(auChamp(x)).not.toContain(J));
  });
  it('mûr, et tous ceux qui en sont chargés pris ailleurs : il le moissonne lui-même', () => {
    let e = village(10, 10, 1, { arbres: 12 });
    e = { ...e, simulation: { ...e.simulation!, parcelles: e.simulation!.parcelles.map((p) => ({ ...p, phase: 'mure' as const, croissance: 1 })) } };
    e = ok(S.ordonner(e, 'ouvrier-1', { genre: 'tache', tacheId: e.simulation!.taches[0]!.id }, { file: false })).etat;
    e = suivre(e, 3, (x) => auChamp(x).includes(J));
    expect(auChamp(e)).toEqual([J]);
  });
  it('mûr, et l’ouvrier a un ordre ordinaire : c’est lui qui le quitte pour moissonner, pas le personnage', () => {
    let e = village(5, 5, 1, { arbres: 12 });
    e = { ...e, simulation: { ...e.simulation!, parcelles: e.simulation!.parcelles.map((p) => ({ ...p, phase: 'mure' as const, croissance: 1 })) } };
    e = ok(S.ordonner(e, 'ouvrier-1', { genre: 'tache', tacheId: e.simulation!.taches[0]!.id })).etat;
    let n = 0;
    suivre(e, 5, (x) => { expect(auChamp(x)).not.toContain(J); if (auChamp(x).includes('ouvrier-1')) n++; });
    expect(n).toBeGreaterThan(30);
  });
  it('l’ouvrier occupé ailleurs par un ordre ne garde pas la place : le champ se fait quand même', () => {
    let e = village(5, 5, 1);
    const p = lui(e, 'ouvrier-1');
    e = ok(S.ordonner(e, p.id, { genre: 'aller', vers: { x: p.x + 1, y: p.y } })).etat;
    e = S.avancer(e, 24 * 2);
    expect(S.champs(e)[0]!.phase).toBe('pousse');
  });
});

describe('autant de monde que le champ en demande', { timeout: 120_000 }, () => {
  const TRAVAUX_DU_CHAMP = ['becher', 'semer', 'desherber', 'recolter'];
  /** Le plus de gens vus ensemble au premier champ, d'ici à ce qu'il pousse. */
  const ensemble = (l: number, h: number, ouvriers: number): number => {
    let n = 0;
    const e = suivre(village(l, h, ouvriers), 24 * 3, (x) => {
      const cle = champDe(x);
      n = Math.max(n, x.simulation!.personnes.filter((p) => p.activite.cle === cle).length);
      return S.champs(x)[0]!.phase === 'pousse';
    });
    expect(S.champs(e)[0]!.phase).toBe('pousse');
    return n;
  };
  it('trois mètres sur cinq : une seule personne à la fois', () => {
    expect(ensemble(3, 5, 3)).toBe(1);
    expect(ensemble(5, 6, 4)).toBe(1);
  });
  it('un champ moyen en occupe deux ou trois, un grand quatre', () => {
    expect(ensemble(8, 7, 5)).toBe(2);
    expect(ensemble(9, 9, 5)).toBe(3);
    expect(ensemble(12, 12, 5)).toBe(4);
  });
  it('à la moisson et au sarclage aussi', () => {
    for (const [phase, plus] of [['mure', { croissance: 1 }], ['pousse', { croissance: 0.3, herbes: 0.5 }]] as const) {
      let e = village(3, 5, 3);
      e = { ...e, simulation: { ...e.simulation!, parcelles: e.simulation!.parcelles.map((p) => ({ ...p, phase, ...plus })) } };
      let vus = 0;
      suivre(e, 10, (x) => { const n = S.gens(x).filter((g) => TRAVAUX_DU_CHAMP.includes(g.travail ?? '')).length; vus = Math.max(vus, n); expect(n).toBeLessThanOrEqual(1); return S.champs(x)[0]!.phase === 'friche'; });
      expect(vus).toBe(1);
    }
  });
  it('les autres prennent un autre champ', () => {
    let e = village(3, 5, 3);
    const c = e.simulation!.parcelles[0]!.cases[0]!;
    e = ok(S.creerChamp(e, rect(c.x + 5, c.y, 4, 5), 'legumes')).etat;
    let deux = 0;
    suivre(e, 12, (x) => { if (auChamp(x, 0).length && auChamp(x, 1).length) deux++; });
    expect(deux).toBeGreaterThan(30);
  });
});

describe('« Prendre le travail qui attend »', { timeout: 120_000 }, () => {
  const relue = (e: EtatJeu): EtatJeu => ({ ...e, simulation: lireSimulation(JSON.parse(JSON.stringify(e.simulation)))! });
  const phrase = (e: EtatJeu): string => S.gens(e).find((g) => g.id === J)!.phrase;
  /** Ni champ, ni arbre, ni chantier : ce que son personnage a en main. */
  const auVillage = (e: EtatJeu): boolean => ['p', 's', 't', 'c', 'a'].includes(lui(e, J).activite.cle?.[0] ?? '');
  it('décoché, il ne part plus de lui-même ni au champ ni au bois ; la case se garde ; recoché, il reprend', () => {
    let e = ok(S.reglerTravailAuto(village(10, 10, 0, { arbres: 6 }), false)).etat;
    e = relue(e);
    expect(e.simulation!.travailSeul).toBe(false);
    e = suivre(e, 30, (x) => void expect(auVillage(x)).toBe(false));
    expect(S.champs(e)[0]!.phase).toBe('friche');
    expect(lui(e, J).besoins.faim).toBeLessThan(0.7);
    expect(S.alertes(e).some((a) => a.id === 'oisif')).toBe(false);
    e = ok(S.reglerTravailAuto(e, true)).etat;
    expect(e.simulation!.travailSeul).toBeUndefined();
    let n = 0;
    suivre(e, 12, (x) => { if (auVillage(x)) n++; });
    expect(n).toBeGreaterThan(60);
  });
  it('décoché en plein travail, il s’arrête aussitôt, et attend tes ordres', () => {
    let e = village(10, 10, 0);
    e = ok(S.reglerRangementAuto(suivre(e, 24, (x) => lui(x, J).activite.cle === champDe(x) && lui(x, J).activite.etape === 'faire'), false)).etat;
    e = ok(S.reglerTravailAuto(e, false)).etat;
    expect(lui(e, J).activite.genre).toBe('oisif');
    expect(phrase(e)).toBe('Attend tes ordres');
    e = S.avancer(e, 0.2);
    expect(auVillage(e)).toBe(false);
  });
  it('un ordre direct est suivi jusqu’au bout, sans détour par un champ mûr', () => {
    let e = ok(S.reglerTravailAuto(village(10, 10, 0, { arbres: 3 }), false)).etat;
    e = { ...e, simulation: { ...e.simulation!, parcelles: e.simulation!.parcelles.map((p) => ({ ...p, phase: 'mure' as const, croissance: 1 })) } };
    const t = e.simulation!.taches[0]!.id;
    e = ok(S.ordonner(e, J, { genre: 'tache', tacheId: t })).etat;
    e = suivre(e, 48, (x) => { expect(auChamp(x)).not.toContain(J); return !x.simulation!.taches.some((y) => y.id === t); });
    expect(e.simulation!.taches.some((y) => y.id === t)).toBe(false);
    const c = ok(S.ordonner(e, J, { genre: 'champ', parcelleId: e.simulation!.parcelles[0]!.id })).etat;
    let n = 0;
    suivre(c, 24, (x) => { if (auChamp(x).includes(J)) n++; });
    expect(n).toBeGreaterThan(60);
  });
  it('ses gens, eux, travaillent comme avant', () => {
    let e = ok(S.reglerTravailAuto(village(5, 6, 1), false)).etat;
    e = S.avancer(e, 48);
    expect(S.champs(e)[0]!.phase).toBe('pousse');
  });
  it('un ouvrier à qui l’on a dit de se reposer ne part pas non plus, et suit ses ordres', () => {
    let e = village(5, 6, 1, { consignes: [] });
    e = ok(S.reglerTravailAuto(ok(S.reglerAutonomie(e, 'ouvrier-1', false)).etat, false)).etat;
    e = suivre(e, 24, (x) => void expect(auChamp(x)).toEqual([]));
    e = ok(S.ordonner(changer(e, J, { x: lui(e, 'ouvrier-1').x, y: lui(e, 'ouvrier-1').y }), 'ouvrier-1', { genre: 'champ', parcelleId: e.simulation!.parcelles[0]!.id })).etat;
    let n = 0;
    suivre(e, 24, (x) => { if (auChamp(x).includes('ouvrier-1')) n++; });
    expect(n).toBeGreaterThan(30);
  });
});
