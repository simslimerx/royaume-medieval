import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as S from '../../src/simulation';
import type { Consigne, IdCulture, Personne } from '../../src/simulation/contrat';
import { nouvellePersonne } from '../../src/simulation/gens';
import { ouvrir } from '../../src/simulation/monde';
import { lireSimulation } from '../../src/simulation/sauvegarde';
import { choisirTravail } from '../../src/simulation/travaux';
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
    let [arbre, eux, moi] = [0, 0, 0];
    const e = suivre(village(10, 10, 2, { arbres: 12 }), 30, (x) => {
      if (lui(x, J).activite.cle === champDe(x)) moi++;
      eux += auChamp(x).length;
      if (S.gens(x).find((g) => g.id === J)!.travail === 'abattre') arbre++;
    });
    expect(moi).toBeLessThan(10);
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
  it('déjà au champ quand on le confie, il le lui laisse dès qu’il arrive', () => {
    let e = changer(village(5, 5, 1, { consignes: [] }), 'ouvrier-1', { autonome: false });
    e = suivre(e, 24, (x) => lui(x, J).activite.cle === champDe(x) && lui(x, J).activite.etape === 'faire');
    expect(auChamp(e)).toContain(J);
    e = changer(e, 'ouvrier-1', { consignes: [CHAMPS], autonome: true });
    // Il ne part que quand l'autre arrive : tous deux y sont, puis l'autre seul.
    const vus: string[] = [];
    e = suivre(e, 12, (x) => { const la = auChamp(x).join('+'); if (la !== vus.at(-1)) vus.push(la); return la === 'ouvrier-1'; });
    expect(vus.slice(-2)).toEqual(['joueur+ouvrier-1', 'ouvrier-1']);
  });
  it('une récolte mûre dont un autre vient à bout ne le détourne plus de ses ordres', () => {
    let e = village(5, 5, 1, { arbres: 2 });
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
      n = Math.max(n, x.simulation!.personnes.filter((p) => p.activite.cle === cle && p.activite.etape === 'faire').length);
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
      suivre(e, 10, (x) => { const n = S.gens(x).filter((g) => TRAVAUX_DU_CHAMP.includes(g.travail ?? '') && lui(x, g.id).activite.etape === 'faire').length; vus = Math.max(vus, n); expect(n).toBeLessThanOrEqual(1); return S.champs(x)[0]!.phase === 'friche'; });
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

/** Une récolte pourrissait : l'ouvrier chargé de couper du bois PUIS des champs restait au bois, et le personnage lui laissait le champ. */
describe('être chargé d’un champ n’est pas y être', { timeout: 240_000 }, () => {
  /** Du bois sans fin, puis les champs. */
  const deuxTravaux = (e: EtatJeu): EtatJeu => {
    for (const s of proches(e, 'arbre', 60, 60)) e = rallier(e, s);
    const p = lui(e, J);
    const bois: Consigne = { travaux: ['abattre', 'ranger'], zone: { x: p.x, y: p.y, rayon: 60 } };
    return { ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((q) => (q.statut === 'solde' ? { ...q, consignes: [bois, CHAMPS] } : q)) } };
  };
  const mur = (e: EtatJeu): EtatJeu => ({ ...e, simulation: { ...e.simulation!, parcelles: e.simulation!.parcelles.map((p) => ({ ...p, phase: 'mure' as const, croissance: 1, depuis: e.simulation!.pas })) } });
  /** Heures jusqu'à la dernière gerbe ; l'infini si cela n'en finit pas. */
  const moisson = (e: EtatJeu, max: number): number => {
    let h = 0;
    while (h < max && S.champs(e)[0]!.phase === 'mure') { e = S.avancer(e, 0.5); h += 0.5; }
    return S.champs(e)[0]!.phase === 'mure' || e.simulation!.parcelles[0]!.origine === 'perdue' ? Infinity : h;
  };
  /** Les heures de la version 5.075, où le personnage y allait toujours : avec un, deux, trois ouvriers. */
  const AVANT: readonly (readonly [number, number, IdCulture, readonly [number, number, number]])[] = [[5, 3, 'ble', [3, 3, 3]], [12, 12, 'ble', [32.5, 32.5, 32.5]], [12, 12, 'legumes', [55, 55, 55]], [20, 20, 'ble', [96, 96, 96]], [20, 20, 'legumes', [129, 130, 130]]];
  it.each(AVANT)('mûr, %i m sur %i (%s) : rentré aussi vite qu’avant, avec un, deux ou trois ouvriers', (l, h, culture, avant) => {
    avant.forEach((heures, i) => expect(moisson(deuxTravaux(mur(village(l, h, i + 1, { culture }))), 300)).toBeLessThanOrEqual(Math.max(heures * 1.2, heures + 2)));
  });
  /** Les vrais outils, et un seul de cette sorte. */
  const unSeul = (e0: EtatJeu, outil: 'faux' | 'pelle' | 'hache'): EtatJeu => {
    const e = ok(S.activerOutils(e0)).etat;
    const o = e.simulation!.outils!;
    return { ...e, simulation: { ...e.simulation!, outils: { ...o, liste: [...o.liste.filter((x) => x.outil !== outil), { id: 'seul', outil, qualite: 'fer', usure: 0, reparations: 0 }] } } };
  };
  it('avec une seule pelle et deux champs, le personnage ne prend pas l’outil que l’ouvrier a posé pour manger', () => {
    let e = unSeul(village(10, 10, 2, { consignes: [] }), 'pelle');
    const c = e.simulation!.parcelles[0]!.cases[0]!;
    e = ok(S.creerChamp(e, rect(c.x, c.y + 11, 10, 6), 'legumes')).etat;
    // Un champ entamé se finit avant que l'autre ne commence : jamais deux champs à moitié bêchés plus de trois heures.
    let deux = 0;
    suivre(e, 24 * 4, (x) => { if (x.simulation!.parcelles.every((p) => p.phase === 'friche' && p.fait > 0.5)) deux++; });
    expect(deux).toBeLessThan(180);
  });
  it('l’outil d’un ouvrier parti se chauffer, ou manger au loin, ne reste pas sans emploi ; une hache non plus', () => {
    const pause = (outil: 'pelle' | 'hache', genre: 'se_chauffer' | 'manger', plusLoin = 0): string | undefined => {
      let e = unSeul(village(10, 10, 1, { arbres: outil === 'hache' ? 6 : 0, consignes: [outil === 'hache' ? { travaux: ['abattre'] } : CHAMPS] }), outil);
      const c = e.simulation!.parcelles[0]!.cases[0]!;
      e = outil === 'pelle' ? ok(S.creerChamp(e, rect(c.x, c.y + 11, 10, 6), 'legumes')).etat : { ...e, simulation: { ...e.simulation!, parcelles: [] } };
      e = suivre(e, 24, (x) => lui(x, 'ouvrier-1').activite.etape === 'faire' && lui(x, 'ouvrier-1').activite.genre === 'travailler');
      const a = lui(e, 'ouvrier-1');
      const { cle } = a.activite;
      const sorte = outil === 'pelle' ? 'becher' : 'abattre';
      e = changer(e, J, { x: a.x + 3, y: a.y, chemin: [], activite: { genre: 'oisif', etape: 'faire' } });
      e = changer(e, 'ouvrier-1', { x: a.x + plusLoin, poste: { cle: `${cle}/${sorte}`, role: '0' }, chemin: [], ordres: [], activite: { genre, etape: 'faire', reste: 0.4 } });
      const m = ouvrir(e);
      return choisirTravail(m, m.sim.personnes.find((p) => p.id === J)!, (t) => t.cle !== cle && t.genre === sorte)?.genre;
    };
    expect(pause('pelle', 'manger')).toBeUndefined();
    expect(pause('pelle', 'manger', 90)).toBe('becher');
    expect(pause('pelle', 'se_chauffer')).toBe('becher');
    expect(pause('hache', 'manger')).toBe('abattre');
    expect(pause('hache', 'se_chauffer')).toBe('abattre');
  });
  it('un ouvrier qui garde le lit n’est pas attendu', () => {
    const e = village(5, 3, 1, { consignes: [{ travaux: ['becher'] }] });
    const prend = (o: Partial<Personne>): string | undefined => { const m = ouvrir(changer(e, 'ouvrier-1', o)); return choisirTravail(m, m.sim.personnes.find((p) => p.id === J)!, (t) => t.cle[0] === 'p')?.cle; };
    expect(prend({})).toBeUndefined();
    expect(prend({ alite: 0 })).toBe(champDe(e));
  });
  it('avec une seule faux, et des buissons à débroussailler, la moisson n’attend pas', () => {
    let e = mur(village(12, 12, 1));
    e = unSeul(e, 'faux');
    for (const s of proches(e, 'buisson', 12)) { const r = S.designer(rallier(e, s), { genre: 'debroussailler', sauvageId: s.id }); if (r.ok) e = r.etat; }
    expect(moisson(e, 300)).toBeLessThan(60);
  });
  it('l’avis pris au babillard donne le même droit au champ que « Chaque jour »', () => {
    let e = mur(village(5, 6, 1));
    const avis = { id: 'avis-1', babillardId: 'panneau', travail: CHAMPS, permanent: true, priorite: 2, bras: 1, pris: ['ouvrier-1'], etat: 'affiche' } as unknown as NonNullable<EtatJeu['simulation']>['avis'] extends readonly (infer A)[] | undefined ? A : never;
    e = { ...e, exterieurs: [...e.exterieurs, { id: 'panneau', type: 'babillard', x: lui(e, J).x + 4, y: lui(e, J).y, angle: 0, graine: 1 } as EtatJeu['exterieurs'][number]], simulation: { ...e.simulation!, avis: [avis], faits: [...e.simulation!.faits!, { id: 'panneau', genre: 'exterieur', type: 'babillard', x: lui(e, J).x + 4, y: lui(e, J).y, qualite: 1 }] } };
    const p = lui(e, J);
    for (const s of proches(e, 'arbre', 40, 60)) e = rallier(e, s);
    e = changer(e, 'ouvrier-1', { consignes: [{ travaux: ['abattre'], zone: { x: p.x, y: p.y, rayon: 60 } }] });
    e = S.avancer(e, 0.1);
    expect(lui(e, 'ouvrier-1').activite.cle).toBe(champDe(e));
  });
  it('le personnage aide celui qui est seul à un grand champ, et le jeu dit pourquoi', () => {
    const vus = new Set<string>();
    suivre(mur(village(20, 20, 1)), 6, (x) => { const a = S.aideAuChamp(x); if (a) vus.add(`${a.nom} ${a.unique}`); });
    expect([...vus]).toEqual(['Aubin true']);
    // Ils sont deux, mais l'autre est au repos : l'écran ne dit plus « ton seul ouvrier ».
    vus.clear();
    suivre(changer(mur(village(20, 20, 2)), 'ouvrier-2', { consignes: [], autonome: false }), 6, (x) => { const a = S.aideAuChamp(x); if (a) vus.add(`${a.nom} ${a.unique}`); });
    expect([...vus]).toEqual(['Aubin false']);
    suivre(mur(village(20, 20, 3)), 6, (x) => void expect(auChamp(x).filter((id) => id !== J).length ? S.aideAuChamp(x) : null).toBeNull());
  });
  it('au repas de l’ouvrier, le personnage n’est pas chassé d’un champ mûr', () => {
    let vide = 0;
    let vus = 0;
    suivre(deuxTravaux(mur(village(20, 20, 1))), 36, (x) => { const h = x.horloge.heure; if (h < 8 || h > 18) return; vus++; if (!auChamp(x).length) vide++; });
    expect(vus).toBeGreaterThan(600);
    expect(vide / vus).toBeLessThan(0.2);
  });
});

describe('au début du printemps', { timeout: 120_000 }, () => {
  /** La veille du printemps suivant : l'hiver finit, et il gèle encore. */
  const finDHiver = (ouvriers: number, culture: IdCulture): EtatJeu => {
    const e = village(6, 5, ouvriers, { culture });
    const pas = 47 * 1440 + 9 * 60;
    return { ...e, horloge: { ...e.horloge, jour: 47, heure: 9 }, simulation: { ...e.simulation!, pas, parcelles: e.simulation!.parcelles.map((p) => ({ ...p, phase: 'bechee' as const, depuis: pas, graines: 10, fait: 0 })), personnes: e.simulation!.personnes.map((p) => (p.contrat ? { ...p, contrat: { ...p.contrat, payeJusqua: 1e9 } } : p)) } };
  };
  it.each([['legumes', 0], ['legumes', 1], ['ble', 3]] as const)('%s : on attend que le gel passe, et le semis tient', (culture, ouvriers) => {
    let seme = 0;
    const e = suivre(finDHiver(ouvriers, culture), 24 * 6, (x) => { const c = S.champs(x)[0]!; if (c.phase === 'pousse') seme++; expect(x.simulation!.parcelles[0]!.origine).not.toBe('gel'); });
    expect(seme).toBeGreaterThan(24 * 60);
    expect(S.champs(e)[0]!.phase).toBe('pousse');
  });
  it('à qui le demande, le jeu dit qu’il gèle, et non qu’il est trop tard', () => {
    const e = S.avancer(finDHiver(0, 'legumes'), 24);
    const r = S.ordonner(e, J, { genre: 'champ', parcelleId: e.simulation!.parcelles[0]!.id });
    expect(r.ok ? '' : r.raison).toMatch(/^Il gèle encore : on sèmera ces légumes dans \d jours?\.$/);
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
