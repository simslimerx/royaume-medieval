import { describe, expect, it } from 'vitest';
import type { EtatJeu, MeublePose } from '../../src/jeu/contrat';
import { JOURS_ANNEE } from '../../src/carte/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { FROIDEUR_FEU } from '../../src/simulation/donnees/besoins';
import { froideur, ouvrir } from '../../src/simulation/monde';
import { choisirTravail, litsAttendus, travailDe } from '../../src/simulation/travaux';
import { litAFinir, litPourLeJoueur, litsPris } from '../../src/simulation/lits';
import { tracerPiece } from '../modele/outils';
import { avec, brancher, ok, pret, refus } from './joueur';
import { verifierComptes } from './verifier';

/** À QUI EST CE LIT, et le coucher (décisions du créateur : `maquettes-lits/DECISIONS-LITS.md`). */
brancher();
const J = S.ID_JOUEUR;
const qui = (e: EtatJeu, id: string): S.Personne => e.simulation!.personnes.find((p) => p.id === id)!;
const changer = (e: EtatJeu, id: string, o: Partial<S.Personne>): EtatJeu => ({ ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((p) => (p.id === id ? { ...p, ...o } : p)) } });
/** Des réserves pleines, comptées au départ. */
const garnir = (e: EtatJeu, contenu: Record<string, number>): EtatJeu => {
  const sim = e.simulation!;
  const avant = sim.stocks[0]!.contenu as Record<string, number>;
  const depart = { ...sim.bilan.depart } as Record<string, number>;
  for (const [x, q] of Object.entries(contenu)) depart[x] = (depart[x] ?? 0) + q - (avant[x] ?? 0);
  return { ...e, simulation: { ...sim, bilan: { ...sim.bilan, depart }, stocks: sim.stocks.map((s, i) => (i ? s : { ...s, contenu: { ...avant, ...contenu } })) } };
};
const a = (e: EtatJeu, heure: number): EtatJeu => ({ ...e, horloge: { ...e.horloge, heure } });
/** Une maison couverte, des lits, et deux ouvriers dedans : Aubin près des lits, Perrine à côté, le personnage du joueur au fond. */
function chez(lits: number, batis = lits): { e: EtatJeu; lits: string[]; o: { x: number; y: number } } {
  const { e: e0, d } = avec();
  let o = { x: 0, y: 0 };
  let e = e0;
  for (let i = 0; i < 900 && !e.maisons.length; i++) { o = { x: d.x + 1 + (i % 30), y: d.y + 1 + Math.floor(i / 30) }; const r = tracerPiece(e0, o, { x: o.x + 9, y: o.y + 6 }); if (r.ok) e = r.etat; }
  e = ok(M.poserOuvertureAuPoint(e, 'porte', { x: o.x + 4, y: o.y + 6 }, 1, undefined, 'porte_planches')).etat;
  const pose = (n: number): void => { e = ok(M.poserMeuble(e, { type: 'paillasse', point: { x: o.x + 1 + n * 1.6, y: o.y + 1.4 }, angle: 0 })).etat; };
  for (let i = 0; i < batis; i++) pose(i);
  e = pret(e);
  for (let i = batis; i < lits; i++) pose(i);
  const p = qui(e, J);
  const autre = (id: string, nom: string, x: number): S.Personne => ({ ...p, id, nom, statut: 'solde', autonome: true, contrat: { salaire: 0, payeJusqua: e.simulation!.pas + 1e6, depuis: 0, abrite: e.simulation!.pas }, x: o.x + x, y: o.y + 3, ordres: [], consignes: [], porte: {}, chemin: [], activite: { genre: 'oisif', etape: 'faire' } });
  e = { ...e, simulation: { ...e.simulation!, personnes: [{ ...p, x: o.x + 8, y: o.y + 5, ordres: [], porte: {}, chemin: [], activite: { genre: 'oisif', etape: 'faire' } }, autre('aubin', 'Aubin', 1.5), autre('perrine', 'Perrine', 3)] } };
  for (const id of [J, 'aubin', 'perrine']) e = changer(e, id, { besoins: { ...p.besoins, faim: 0, froid: 0, repos: 0, sommeil: 0.7 } });
  return { e, lits: e.meubles.filter((f) => f.type === 'paillasse').map((f) => f.id), o };
}
const nuit = (e: EtatJeu): EtatJeu => S.avancer(a(e, 22), 1);
const ouDort = (e: EtatJeu): (string | null)[] => [J, 'aubin', 'perrine'].map((id) => (qui(e, id).activite.genre === 'dormir' ? qui(e, id).activite.meubleId ?? 'terre' : null));

describe('le personnage du joueur passe en premier', () => {
  it('un seul lit : un ouvrier plus près le lui laisse ; deux lits : le premier ouvrier prend l’autre', () => {
    const un = chez(1);
    expect(ouDort(nuit(un.e))).toEqual([un.lits[0], 'terre', 'terre']);
    const deux = chez(2);
    const la = ouDort(nuit(deux.e));
    expect(deux.lits).toContain(la[0]);
    expect(la.slice(1).sort()).toEqual([deux.lits.find((x) => x !== la[0]), 'terre'].sort());
  });
  it('dans une partie d’avant, chacun garde le lit où il dort ; le joueur n’en déloge personne', () => {
    const { e, lits } = chez(1);
    expect(ouDort(nuit(changer(e, 'aubin', { lit: lits[0]! })))).toEqual(['terre', lits[0], 'terre']);
  });
});

describe('« À qui ? »', () => {
  it('un lit donné est gardé, même vide, et il y dort', () => {
    const { e, lits } = chez(2);
    const r = ok(S.donnerLeLit(e, lits[1]!, 'perrine'));
    expect(r.avis).toBe('Ce lit est à Perrine.');
    const loin = changer(r.etat, 'perrine', { activite: { genre: 'souffler', etape: 'faire' }, besoins: { ...qui(e, 'perrine').besoins, sommeil: 0, repos: 0.9 } });
    expect(ouDort(S.avancer(a(loin, 20.5), 0.4)).slice(0, 2)).toEqual([lits[0], 'terre']);
    expect(ouDort(nuit(r.etat))[2]).toBe(lits[1]);
  });
  it('donné à un autre, celui d’avant le perd et le jeu le dit ; puis au premier venu', () => {
    const { e, lits } = chez(1);
    const habitude = changer(e, 'perrine', { lit: lits[0]! });
    expect(S.aQuiEstLeLit(habitude, lits[0]!)).toMatchObject({ nom: 'Perrine', donne: false });
    const r = ok(S.donnerLeLit(habitude, lits[0]!, 'aubin'));
    expect(r.avis).toBe('Ce lit est à Aubin. Perrine n’a plus de lit.');
    expect(S.sonLit(r.etat, 'perrine')).toBeNull();
    expect(S.sonLit(r.etat, 'aubin')).toEqual({ meubleId: lits[0], fini: true });
    expect(ouDort(nuit(r.etat))[1]).toBe(lits[0]);
    const libre = ok(S.donnerLeLit(r.etat, lits[0]!, null));
    expect([libre.avis, S.aQuiEstLeLit(libre.etat, lits[0]!)]).toEqual(['Ce lit est au premier venu.', null]);
    expect(ok(S.donnerLeLit(r.etat, lits[0]!, J)).avis).toBe('Ce lit est à toi. Aubin n’a plus de lit.');
  });
  it('un lit en chantier se donne aussi, et personne n’en a deux', () => {
    const { e, lits } = chez(2, 1);
    let f = ok(S.donnerLeLit(e, lits[0]!, 'aubin')).etat;
    const r = ok(S.donnerLeLit(f, lits[1]!, 'aubin'));
    expect(r.avis).toBe('Ce lit est à Aubin. Il y dormira quand il sera fini.');
    f = r.etat;
    expect(S.sonLit(f, 'aubin')).toEqual({ meubleId: lits[1], fini: false });
    expect(qui(f, 'aubin').lit).toBe(lits[0]);
  });
  it('celui qui dort dedans ce soir-là n’en refait pas son lit', () => {
    const { e, lits } = chez(1);
    const dort = nuit(changer(e, 'perrine', { lit: lits[0]! }));
    expect(ouDort(dort)[2]).toBe(lits[0]);
    const f = S.avancer(ok(S.donnerLeLit(dort, lits[0]!, 'aubin')).etat, 1);
    expect(qui(f, 'perrine').lit).toBeUndefined();
  });
  it('refusé pour ce qui n’est pas un lit, ou à qui ne vit pas là ; la sauvegarde le garde ; il part, son lit se libère', () => {
    const { e, lits } = chez(1);
    expect(refus(S.donnerLeLit(e, 'rien', J))).toBe('Ce lit ne peut pas se donner.');
    expect(refus(S.donnerLeLit(e, lits[0]!, 'inconnu'))).toBe('Cette personne ne vit pas chez toi.');
    const f = ok(S.donnerLeLit(e, lits[0]!, 'aubin')).etat;
    const lu = ok(M.deserialiser(M.serialiser(f)) as { ok: true; etat: EtatJeu }).etat;
    expect(qui(lu, 'aubin').litReserve).toBe(lits[0]);
    const parti = ok(S.renvoyer(f, 'aubin')).etat;
    expect(S.aQuiEstLeLit(parti, lits[0]!)).toBeNull();
  });
});

describe('un lit en chantier presse, tant que quelqu’un n’en a pas', () => {
  it('du premier bois à la dernière cheville, et autant de lits qu’il en manque', () => {
    const { e, lits } = chez(5, 1);
    const m = ouvrir(S.avancer(e, 1 / 60));
    // Trois personnes, un lit : deux sur les quatre en chantier.
    expect(litsAttendus(m).size).toBe(2);
    const [premier] = litsAttendus(m);
    expect([travailDe(m, `a:${premier}`), travailDe(m, `c:${premier}`)].some((t) => t?.litEnCours)).toBe(true);
    const donne = ouvrir(S.avancer(ok(S.donnerLeLit(e, lits[4]!, 'perrine')).etat, 1 / 60));
    expect(litsAttendus(donne).has(lits[4]!)).toBe(true);
    const tous = chez(4, 3);
    expect(litsAttendus(ouvrir(S.avancer(tous.e, 1 / 60))).size).toBe(0);
  });
  it('on y va avant l’ordinaire', () => {
    const { e, lits, o } = chez(2, 1);
    let f = garnir(e, { paille: 60, bois: 60 });
    f = ok(M.poserMeuble(f, { type: 'coffre', point: { x: o.x + 7, y: o.y + 1 }, angle: 0 })).etat;
    f = S.avancer(a(f, 9), 1 / 60);
    const t = choisirTravail(ouvrir(f), qui(f, 'aubin'));
    expect(t?.cle.slice(2)).toBe(lits[1]);
  });
});

describe('finir son lit avant de se coucher', () => {
  /** Une paillasse dont il ne reste que tant d'heures, tout étant là. */
  const presque = (reste: number, heure = 21): { e: EtatJeu; lit: string } => {
    const { e, lits } = chez(1, 0);
    let f = garnir(e, { paille: 60, bois: 60 });
    f = changer(changer(f, J, { autonome: false }), 'perrine', { autonome: false });
    f = a(f, 8);
    for (const id of [J, 'aubin', 'perrine']) f = changer(f, id, { besoins: { ...qui(f, id).besoins, sommeil: 0 } });
    f = ok(S.donnerLeLit(f, lits[0]!, 'aubin')).etat;
    for (let i = 0; i < 40 * 12; i++) { const c = S.chantiers(f).find((x) => x.id === lits[0]); const t = travailDe(ouvrir(f), `c:${lits[0]}`); if (!c || (t && !travailDe(ouvrir(f), `a:${lits[0]}`) && t.heures - t.fait < reste * 0.9)) break; f = S.avancer(f, 1 / 12); }
    expect(S.sonLit(f, 'aubin')).toEqual({ meubleId: lits[0], fini: false });
    return { e: changer(a(f, heure), 'aubin', { besoins: { ...qui(f, 'aubin').besoins, faim: 0, sommeil: 0.5 } }), lit: lits[0]! };
  };
  it('une demi-heure d’ouvrage : il finit, puis dort dedans', () => {
    const { e, lit } = presque(0.5);
    expect(litAFinir(ouvrir(e), qui(e, 'aubin'))?.cle).toBe(`c:${lit}`);
    let f = S.avancer(e, 0.1);
    expect(qui(f, 'aubin').activite.genre).not.toBe('dormir');
    f = S.avancer(f, 2);
    expect(S.sonLit(f, 'aubin')).toEqual({ meubleId: lit, fini: true });
    expect(ouDort(f)[1]).toBe(lit);
    verifierComptes(f);
  });
  it('des heures encore, ou épuisé : il se couche ; et les autres ne veillent pas pour lui', () => {
    const { e } = presque(5);
    expect(ouDort(S.avancer(e, 0.3))[1]).not.toBeNull();
    const { e: court } = presque(0.5);
    expect(ouDort(S.avancer(changer(court, 'aubin', { besoins: { ...qui(court, 'aubin').besoins, sommeil: 0.85 } }), 0.3))[1]).not.toBeNull();
    expect(litAFinir(ouvrir(court), qui(court, 'perrine'))).toBeNull();
  });
});

describe('les suites de la relecture', () => {
  /** Un lit donné à Aubin, à un quart d'heure de la fin, à l'heure du coucher. */
  const auCoucher = (): { e: EtatJeu; lit: string } => {
    const { e, lits } = chez(1, 0);
    let f = garnir(e, { paille: 60, bois: 60 });
    for (const id of [J, 'aubin', 'perrine']) f = changer(f, id, { autonome: id === 'aubin', besoins: { ...qui(f, id).besoins, sommeil: 0 } });
    f = ok(S.donnerLeLit(a(f, 8), lits[0]!, 'aubin')).etat;
    for (let i = 0; i < 480; i++) { const m = ouvrir(f); const t = travailDe(m, `c:${lits[0]}`); if (t && !travailDe(m, `a:${lits[0]}`) && t.heures - t.fait < 0.4) break; f = S.avancer(f, 1 / 12); }
    return { e: changer(a(f, 21), 'aubin', { activite: { genre: 'oisif', etape: 'faire' }, besoins: { ...qui(f, 'aubin').besoins, faim: 0, sommeil: 0.5 } }), lit: lits[0]! };
  };
  const veille = (e: EtatJeu, id: string): boolean => litAFinir(ouvrir(e), qui(e, id)) !== null;
  it('un enfant à qui bâtir est interdit ne veille pas pour finir son lit', () => {
    const { e, lit } = auCoucher();
    expect(veille(e, 'aubin')).toBe(true);
    const ne = (ans: number): Partial<S.Personne> => ({ vie: { ...qui(e, 'aubin').vie, ne: e.simulation!.pas - ans * JOURS_ANNEE * 1440 } as NonNullable<S.Personne['vie']> });
    expect(veille(changer(e, 'aubin', ne(9)), 'aubin')).toBe(false);
    expect(veille(changer(e, 'aubin', { ...ne(9), activite: { genre: 'travailler', etape: 'faire', cle: `c:${lit}` } }), 'aubin')).toBe(false);
    expect(veille(changer(e, 'aubin', ne(25)), 'aubin')).toBe(true);
  });
  it('« Prendre le travail qui attend » décoché : le personnage ne s’y met pas de lui-même ; coché, ou sur ordre, oui', () => {
    const { e, lit } = auCoucher();
    let f = ok(S.donnerLeLit(e, lit, J)).etat;
    f = changer(f, J, { autonome: true, besoins: qui(f, 'aubin').besoins });
    const seul = (x: EtatJeu, oui: boolean): EtatJeu => ok(S.reglerTravailAuto(x, oui)).etat;
    expect([veille(seul(f, true), J), veille(seul(f, false), J)]).toEqual([true, false]);
    const o = ok(S.ordonner(seul(f, false), J, { genre: 'chantier', chantierId: lit })).etat;
    const ordre = qui(o, J).ordres[0]!.id;
    expect(veille(changer(o, J, { activite: { genre: 'travailler', etape: 'faire', cle: `c:${lit}`, ordre } }), J)).toBe(true);
  });
  it('une maison dont un lit est donné n’est pas vide, et la raison le dit', () => {
    const { e, lits, o } = chez(1);
    // Une autre maison ailleurs : la sienne n'est plus la seule.
    let deux = e;
    for (let i = 0; i < 900 && deux.maisons.length < 2; i++) { const q = { x: o.x - 12 + (i % 30), y: o.y + 8 + Math.floor(i / 30) }; const x = tracerPiece(e, q, { x: q.x + 5, y: q.y + 4 }); if (x.ok) { const y = M.poserOuvertureAuPoint(x.etat, 'porte', { x: q.x + 2, y: q.y + 4 }, 1, undefined, 'porte_planches'); if (y.ok) deux = pret(y.etat); } }
    const vides = (x: EtatJeu): string[] => S.maisonsVides(x).map((m) => m.maisonId);
    expect(vides(deux)).toContain(e.maisons[0]!.id);
    const donne = ok(S.donnerLeLit(deux, lits[0]!, 'aubin')).etat;
    // Il dort ailleurs, au chaud : le lit donné reste le sien.
    const ailleurs = changer(donne, 'aubin', { lit: 'ailleurs' });
    expect(vides(ailleurs)).not.toContain(e.maisons[0]!.id);
    expect(S.refusLogement(ailleurs, e.maisons[0]!.id)).toBe('Un lit y est à Aubin : laisse-le d’abord « Au premier venu ».');
  });
});

describe('par grand froid', () => {
  const lits = (n: number): MeublePose[] => chez(n).e.meubles.filter((f) => f.type === 'paillasse');
  it('le lit au chaud est laissé au personnage, même s’il en a un au froid ; pas s’il y est déjà', () => {
    const { e } = chez(3);
    const l = e.meubles.filter((f) => f.type === 'paillasse');
    const [froid, donne, chaud] = [l[0]!, l[1]!, l[2]!];
    const f = changer(changer(e, 'aubin', { litReserve: donne.id, lit: donne.id }), J, { lit: froid.id });
    const garde = (x: EtatJeu): string | undefined => litPourLeJoueur(ouvrir(x), qui(x, 'aubin'), [donne, chaud], (b) => b.id === chaud.id);
    expect(garde(f)).toBe(chaud.id);
    expect(garde(changer(f, J, { lit: undefined as never }))).toBe(chaud.id);
    expect(garde(changer(f, J, { lit: chaud.id }))).toBeUndefined();
    // Sans grand froid, il a son lit : on ne lui en garde pas un second.
    expect(litPourLeJoueur(ouvrir(f), qui(f, 'aubin'), [donne, chaud])).toBeUndefined();
  });
  it('une nuit d’hiver, deux maisons, une seule chauffée : le personnage a le lit chaud, Aubin celui qu’on lui a donné', () => {
    const { e: e0, lits: [froid], o } = chez(1);
    let e = e0;
    for (let i = 0; i < 900 && e.maisons.length < 2; i++) { const q = { x: o.x - 14 + (i % 30), y: o.y + 8 + Math.floor(i / 30) }; const x = tracerPiece(e0, q, { x: q.x + 7, y: q.y + 5 }); if (!x.ok) continue; const y = M.poserOuvertureAuPoint(x.etat, 'porte', { x: q.x + 3, y: q.y + 5 }, 1, undefined, 'porte_planches'); if (y.ok) e = ok(M.poserMeuble(ok(M.poserMeuble(y.etat, { type: 'foyer', point: { x: q.x + 5.5, y: q.y + 2 }, angle: 0 })).etat, { type: 'paillasse', point: { x: q.x + 1, y: q.y + 1.4 }, angle: 0 })).etat; }
    e = pret(e);
    const chaud = e.meubles.filter((f) => f.type === 'paillasse').map((f) => f.id).find((x) => x !== froid)!;
    e = ok(S.donnerLeLit(e, froid!, 'aubin')).etat;
    const hiver = { ...e, horloge: { ...e.horloge, heure: 22, jour: Math.floor(0.85 * JOURS_ANNEE) }, simulation: { ...e.simulation!, stocks: e.simulation!.stocks.map((s) => (s.genre === 'foyer' ? { ...s, contenu: { bois: 12 } } : s)) } };
    // Aubin choisit d'abord : c'est lui qui prenait le lit chaud.
    const tot = changer(changer(hiver, J, { besoins: { ...qui(hiver, J).besoins, sommeil: 0.1 } }), 'perrine', { besoins: { ...qui(hiver, 'perrine').besoins, sommeil: 0.1 } });
    const m = ouvrir(tot);
    expect(froideur(m)).toBeGreaterThanOrEqual(FROIDEUR_FEU);
    const f = S.avancer(tot, 0.5);
    expect(ouDort(f)[1]).toBe(froid);
    const g = S.avancer(changer(f, J, { besoins: { ...qui(f, J).besoins, sommeil: 0.7 } }), 0.7);
    expect(ouDort(g)[0]).toBe(chaud);
  });
  it('couché ailleurs pour la nuit, il n’en bloque pas deux, et le sien reste le sien', () => {
    const [a0, b0] = lits(2);
    const p = { litReserve: a0!.id, lit: a0!.id, activite: { genre: 'dormir', etape: 'faire', meubleId: b0!.id } } as S.Personne;
    expect(litsPris(p).filter(Boolean)).toEqual([b0!.id]);
    expect(litsPris({ ...p, activite: { genre: 'oisif', etape: 'faire' } }).filter(Boolean)).toEqual([a0!.id, a0!.id]);
    const { e, lits: ids } = chez(2);
    const f = changer(ok(S.donnerLeLit(e, ids[0]!, 'aubin')).etat, 'aubin', { activite: { genre: 'dormir', etape: 'faire', meubleId: ids[1]! } });
    const g = S.avancer(a(f, 22), 0.5);
    expect([qui(g, 'aubin').lit, qui(g, 'aubin').litReserve]).toEqual([ids[0], ids[0]]);
  });
});
