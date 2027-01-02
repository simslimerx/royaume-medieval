import { describe, expect, it } from 'vitest';
import { ficheExterieur } from '../../src/donnees/exterieur';
import { MOBILIER } from '../../src/donnees/mobilier';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import type { Personne } from '../../src/simulation/contrat';
import { nouvellePersonne } from '../../src/simulation/gens';
import { lireSimulation } from '../../src/simulation/sauvegarde';
import { avecAccueil as avec, accueillant as nouvelle, brancher, jouerPatron, jours, ok, phrases, pret, proches, rallier, rect, refus } from './joueur';
import { verifierComptes } from './verifier';

brancher();
// Tant que le catalogue n'a pas sa fiche, celle d'une pancarte fait l'affaire : ces essais ne portent que sur les règles.
if (!ficheExterieur('babillard')) Object.assign(MOBILIER, { babillard: { ...MOBILIER.pancarte_poteaux, nom: 'Babillard' } });
const J = S.ID_JOUEUR;
const lui = (e: EtatJeu, id: string): Personne => e.simulation!.personnes.find((p) => p.id === id)!;
const relu = (e: EtatJeu) => lireSimulation(JSON.parse(JSON.stringify(e.simulation)))!;
const garnir = (e: EtatJeu, contenu: Record<string, number>): EtatJeu => {
  const sim = e.simulation!;
  const avant = sim.stocks[0]!.contenu as Record<string, number>;
  const depart = { ...sim.bilan.depart } as Record<string, number>;
  for (const [r, q] of Object.entries(contenu)) depart[r] = (depart[r] ?? 0) + q - (avant[r] ?? 0);
  return { ...e, simulation: { ...sim, bilan: { ...sim.bilan, depart }, stocks: sim.stocks.map((s, i) => (i ? s : { ...s, contenu: { ...avant, ...contenu } })) } };
};
/** Le joueur, une hutte pour lui, une autre libre, et de quoi manger. */
function accueillant(): { e: EtatJeu; d: { x: number; y: number } } {
  const { e: e0, d } = avec();
  let e = ok(M.poserExterieur(e0, { type: 'hutte_branches', point: { x: d.x + 14, y: d.y + 14 } })).etat;
  e = ok(M.poserExterieur(e, { type: 'hutte_branches', point: { x: d.x + 14, y: d.y + 20 } })).etat;
  return { e: garnir(pret(e), { pain: 200 }), d };
}
const jusquA = (e: EtatJeu, test: (e: EtatJeu) => boolean, heures = 24 * 8): EtatJeu => {
  for (let h = 0; h < heures && !test(e); h++) e = S.avancer(e, 1);
  expect(test(e)).toBe(true);
  return e;
};
const candidat = (e: EtatJeu): Personne | undefined => e.simulation!.personnes.find((p) => p.venue?.etape === 'attendre');
/** Quelqu'un à la solde du joueur, tout près de lui. */
function embauche(e: EtatJeu, plus: Partial<Personne> = {}, dx = 3): EtatJeu {
  const p = lui(e, J);
  const { pas } = e.simulation!;
  const n = e.simulation!.personnes.length;
  const q = { ...nouvellePersonne({ id: `ouvrier-${n}`, nom: ['Aubin', 'Perrin', 'Colas', 'Josse', 'Lubin', 'Raoul', 'Simon', 'Robin', 'Ancel', 'Denis'][n - 1]!, statut: 'solde', vocation: 'paysan', metiers: { paysan: 0.9 }, x: p.x + dx, y: p.y }), contrat: { salaire: 0, payeJusqua: pas, depuis: pas, abrite: pas }, ...plus };
  return { ...e, simulation: { ...e.simulation!, personnes: [...e.simulation!.personnes, q] } };
}
const AUBIN = 'ouvrier-1';
/** Pose un babillard fini à côté du joueur. */
function avecBabillard(e: EtatJeu, x: number, y: number, id = 'objet-900'): EtatJeu {
  return { ...e, exterieurs: [...e.exterieurs, { id, type: 'babillard', x, y, angle: 0, graine: 1 } as EtatJeu['exterieurs'][number]], simulation: { ...e.simulation!, faits: [...e.simulation!.faits!, { id, genre: 'exterieur', type: 'babillard', x, y, qualite: 1 }] } };
}

describe('engager', { timeout: 60000 }, () => {
  it('personne ne vient tant qu’on ne peut ni loger ni nourrir ; le jeu dit quoi faire', () => {
    const { e } = avec();
    expect(S.attrait(e)).toMatchObject({ pret: false, places: 0, phrase: 'Pour engager quelqu’un, il faut le loger : pose un lit de plus sous un toit, ou une hutte.' });
    const { e: loge } = accueillant();
    expect(S.couchages(loge)).toBe(2);
    expect(S.attrait(garnir(loge, { pain: 1, fromage: 0.1, legumes: 0.1 }))!.phrase).toMatch(/il faut le nourrir : garde 4 jours/);
    expect(jours(garnir(loge, { pain: 1, fromage: 0.1, legumes: 0.1 }), 5).simulation!.personnes.filter((p) => p.venue)).toEqual([]);
  });

  it('un journalier vient à pied, attend qu’on lui parle, puis se met à l’ouvrage', () => {
    const { e: e0, d } = accueillant();
    let e = jusquA(e0, (x) => !!candidat(x));
    const c = candidat(e)!;
    expect(phrases(e)).toContain(`${c.nom}, paysan, cherche du travail : va lui parler.`);
    expect(S.gens(e).find((g) => g.id === c.id)).toMatchObject({ statut: 'libre', venue: 'attendre', metier: 'Paysan' });
    expect(refus(S.ordonner(e, c.id, { genre: 'manger' }))).toMatch(/n’est pas à ton service/);
    expect(relu(e)).toEqual(e.simulation);
    // Il est au bout du domaine : le personnage va lui parler, et l'engage en arrivant.
    e = { ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((p) => (p.id === J ? { ...p, x: d.x + 38.5, y: d.y + 38.5, activite: { genre: 'oisif', etape: 'faire' }, chemin: [] } : p)) } };
    expect(refus(S.engager(e, c.id))).toBe('Il n’entend pas : approche-toi de lui.');
    // À portée de voix, mais pas en face : il y va d'abord aussi.
    const k = lui(e, c.id);
    const aVoix = { ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((p) => (p.id === J ? { ...p, x: k.x + 7, y: k.y } : p)) } };
    expect(refus(S.engager(aVoix, c.id))).toBe('Il n’entend pas : approche-toi de lui.');
    expect(ok(S.engager(aVoix, c.id, { aller: true })).avis).toMatch(/^Ton personnage va parler à/);
    const demande = ok(S.engager(e, c.id, { aller: true }));
    expect(demande.avis).toBe(`Ton personnage va parler à ${c.nom}, et l’engagera en arrivant.`);
    expect(relu(demande.etat)).toEqual(demande.etat.simulation);
    e = jusquA(demande.etat, (x) => lui(x, c.id).statut === 'solde', 6);
    expect(lui(e, c.id)).toMatchObject({ statut: 'solde', autonome: true, contrat: { salaire: 0 } });
    expect(refus(S.engager(e, c.id))).toMatch(/travaille déjà pour toi/);
    expect(relu(e)).toEqual(e.simulation);
    e = ok(S.creerChamp(e, rect(d.x + 20, d.y + 24, 8, 8), 'legumes')).etat;
    e = ok(S.reglerAutonomie(e, J, false)).etat;
    e = jours(e, 3);
    expect(S.champs(e)[0]!.phase).toBe('pousse');
    // Il mange sur les réserves et dort à l'abri.
    expect(lui(e, c.id).besoins.faim).toBeLessThan(0.5);
    expect(lui(e, c.id).lit).toBeDefined();
    expect(lui(e, c.id).lit).not.toBe(lui(e, J).lit);
    expect(lui(e, c.id).contrat!.plainte).toBeUndefined();
    verifierComptes(e);
  });

  it('il repart pendant que le personnage va vers lui : on ne le suit pas, et le jeu le dit ; sans lit libre, on le sait en l’engageant de loin', () => {
    const e = jusquA(accueillant().e, (x) => !!candidat(x));
    const c = candidat(e)!;
    const loin = { ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((p) => (p.id === J ? { ...p, x: c.x + 25, y: c.y, chemin: [], ordres: [], activite: { genre: 'oisif' as const, etape: 'faire' as const } } : p)) } };
    const demande = ok(S.engager(loin, c.id, { aller: true })).etat;
    const parti = { ...demande, simulation: { ...demande.simulation!, personnes: demande.simulation!.personnes.map((p) => (p.id === c.id ? { ...p, venue: { ...p.venue!, etape: 'repartir' as const } } : p)) } };
    const f = S.avancer(parti, 3 / 60);
    expect(lui(f, J).ordres.filter((o) => o.genre === 'prevenir')).toEqual([]);
    expect(phrases(S.avancer(parti, 3 / 60)).join(' ')).toContain(`${c.nom} est reparti`);
    const sansLit = { ...loin, meubles: [], exterieurs: [] };
    expect(ok(S.engager(sansLit, c.id, { aller: true })).avis).toMatch(/l’engagera en arrivant\. .* n’a pas de lit : pose-en un/);
  });

  it('laissé sans réponse, il reprend la route, et le suivant tarde davantage', () => {
    let e = jusquA(accueillant().e, (x) => !!candidat(x));
    const { id, nom } = candidat(e)!;
    e = jusquA(e, (x) => lui(x, id)?.venue?.etape === 'repartir', 60);
    expect(phrases(e)).toContain(`${nom} a repris la route.`);
    e = jusquA(e, (x) => !lui(x, id), 48);
    const parti = e.simulation!.pas;
    e = jusquA(e, (x) => !!candidat(x), 24 * 12);
    expect(e.simulation!.pas - parti).toBeGreaterThan(4 * 1440);
  });

  it('de trop loin, on ne peut ni l’engager ni le renvoyer', () => {
    const e = embauche(avec().e, {}, 25);
    expect(refus(S.renvoyer(e, AUBIN))).toBe('Il n’entend pas : approche-toi de lui.');
  });
});

describe('payer, garder, perdre', { timeout: 60000 }, () => {
  it('la paie se fait chaque jour ; sans pièces, il se plaint, travaille mal, puis s’en va, après avoir prévenu', () => {
    const { e: e0 } = accueillant();
    let e = embauche({ ...e0, simulation: { ...e0.simulation!, pieces: 9 } }, { contrat: { salaire: 4, payeJusqua: e0.simulation!.pas, depuis: e0.simulation!.pas, abrite: e0.simulation!.pas } });
    e = jours(e, 1.5);
    expect(S.pieces(e)).toBe(1);
    expect(S.gens(e).find((g) => g.id === AUBIN)!.contrat).toEqual({ salaire: 4, payes: 0 });
    e = jusquA(e, (x) => !!lui(x, AUBIN).contrat?.plainte, 60);
    expect(phrases(e)).toContain('Aubin n’est pas payé et travaille mal : paie-le, ou il partira dans 3 jours.');
    expect(relu(e)).toEqual(e.simulation);
    // Payé à temps, il reste.
    const doit = S.ceQuOnDoit(e, AUBIN);
    expect(doit).toBeGreaterThanOrEqual(4);
    expect(refus(S.payer(e, AUBIN, 3))).toMatch(/^Il te manque \d+ pièces\.$/);
    const paye = S.avancer(ok(S.payer({ ...e, simulation: { ...e.simulation!, pieces: 40 } }, AUBIN, 3)).etat, 2);
    expect(lui(paye, AUBIN).contrat!.plainte).toBeUndefined();
    // Sinon il part, et ce qu'il portait reste.
    e = jusquA(e, (x) => lui(x, AUBIN)?.venue?.etape === 'repartir', 80);
    expect(phrases(e)).toContain('Aubin s’en va : il n’était pas payé.');
    e = jusquA(e, (x) => !lui(x, AUBIN), 40);
    verifierComptes(e);
  });

  it('nourri et logé, il ne demande pas de pièces ; sans toit, il se plaint', () => {
    const { e: e0 } = avec();
    let e = embauche(garnir(e0, { pain: 200 }));
    expect(refus(S.payer(e, AUBIN))).toBe('Aubin est nourri et logé : tu ne lui dois pas de pièces.');
    e = jusquA(e, (x) => !!lui(x, AUBIN).contrat?.plainte, 80);
    expect(phrases(e).some((p) => /^Aubin dort dehors et travaille mal : il lui faut un lit sous un toit, ou une hutte/.test(p))).toBe(true);
    expect(S.pieces(e)).toBe(S.pieces(e0));
  });

  it('renvoyé, il rend sa tâche et quitte le pays', () => {
    const { e: e0 } = accueillant();
    const s = proches(e0, 'arbre', 1)[0]!;
    let e = ok(S.ordonner(embauche(rallier(e0, s)), AUBIN, { genre: 'abattre', sauvageId: s.id })).etat;
    expect(e.simulation!.taches[0]!.pour).toBe(AUBIN);
    e = ok(S.renvoyer(e, AUBIN)).etat;
    expect(e.simulation!.taches[0]!.pour).toBeUndefined();
    expect(phrases(e)).toContain('Aubin s’en va : tu l’as renvoyé.');
    expect(S.gens(e).find((g) => g.id === AUBIN)).toMatchObject({ statut: 'libre', venue: 'repartir', phrase: 'S’en va' });
    jusquA(e, (x) => !lui(x, AUBIN), 40);
  });
});

describe('le babillard', { timeout: 60000 }, () => {
  function domaine(): { e: EtatJeu; id: string } {
    const { e: e0, d } = accueillant();
    const e = ok(S.creerChamp(embauche(avecBabillard(e0, d.x + 18, d.y + 16)), rect(d.x + 22, d.y + 24, 5, 5), 'legumes')).etat;
    // Personne ne fait rien de soi-même : on ne voit que ce que l'avis fait faire.
    return { e: ok(S.reglerAutonomie(ok(S.reglerAutonomie(e, J, false)).etat, AUBIN, false)).etat, id: 'objet-900' };
  }
  const CHAMPS = { travaux: ['becher', 'semer', 'apporter_graines'] as const };
  it('une feuille ne vaut qu’une fois clouée ; lue et prise, elle s’en va quand le travail est fait', () => {
    const { e: e0, id } = domaine();
    const r = ok(S.preparerAvis(e0, id, { travail: CHAMPS }));
    let e = S.avancer(r.etat, 3);
    expect(S.avisAffiches(e, id)).toBe(0);
    expect(S.babillard(e, id)).toMatchObject({ aClouer: 1, avis: [{ etat: 'a_afficher', travaux: 'Bêcher, semer, apporter les graines', pris: [] }] });
    e = ok(S.ordonner(e, J, { genre: 'afficher', babillardId: id })).etat;
    const gestes = new Set<string>();
    for (let i = 0; i < 600 && !S.babillard(e, id).avis[0]?.pris.length; i++) {
      e = S.avancer(e, 1 / 60);
      gestes.add(S.gens(e).find((g) => g.id === AUBIN)!.dessin.pose!);
    }
    expect(S.avisAffiches(e, id)).toBe(1);
    expect(S.feuilles(e, id)).toEqual([{ id: r.avisId, permanent: false, presse: false }]);
    expect([...gestes]).toContain('lire');
    expect(S.babillard(e, id).avis[0]!.pris).toEqual(['Aubin']);
    expect(relu(e)).toEqual(e.simulation);
    e = jusquA(e, (x) => S.avisAffiches(x, id) === 0, 72);
    expect(S.champs(e)[0]!.phase).toBe('pousse');
    verifierComptes(e);
  });

  it('un avis permanent reste au panneau et sert chaque jour ; retiré, il attend qu’on l’ôte', () => {
    const { e: e0, id } = domaine();
    let e = ok(S.preparerAvis(e0, id, { travail: { travaux: [...CHAMPS.travaux, 'desherber', 'recolter'] }, permanent: true })).etat;
    e = jours(ok(S.ordonner(e, J, { genre: 'afficher', babillardId: id })).etat, 14);
    expect(S.avisAffiches(e, id)).toBe(1);
    expect(e.simulation!.bilan.recolte.legumes).toBeGreaterThan(3);
    const a = S.babillard(e, id).avis[0]!;
    e = ok(S.retirerAvis(e, a.id)).etat;
    expect(S.babillard(e, id).avis[0]!.etat).toBe('a_retirer');
    expect(S.avisAffiches(e, id)).toBe(1);
    e = jusquA(ok(S.ordonner(e, J, { genre: 'afficher', babillardId: id })).etat, (x) => S.avisAffiches(x, id) === 0, 12);
    expect(e.simulation!.avis).toEqual([]);
  });

  it('l’intendant cloue à la place du joueur ; chacun va au panneau de sa zone', () => {
    const { e: e0, id } = domaine();
    let e = ok(S.nommerIntendant(e0, id, AUBIN)).etat;
    e = ok(S.reglerAutonomie(ok(S.preparerAvis(e, id, { travail: CHAMPS })).etat, AUBIN, true)).etat;
    expect(refus(S.ordonner(e, J, { genre: 'afficher', babillardId: id }))).toBe('Ce panneau est confié à Aubin.');
    const depart = { x: lui(e, J).x, y: lui(e, J).y };
    e = jusquA(e, (x) => S.avisAffiches(x, id) === 1, 6);
    expect(lui(e, J)).toMatchObject(depart);
    expect(S.babillard(e, id).intendant).toBe(AUBIN);
    // Le panneau enlevé emporte ses feuilles.
    expect(S.avancer({ ...e, exterieurs: e.exterieurs.filter((x) => x.id !== id) }, 0.1).simulation!.avis).toEqual([]);
  });

  it('réservé à un métier, il attend celui qui le connaît ; et le panneau a une limite', () => {
    const { e: e0, id } = domaine();
    let e = ok(S.preparerAvis(e0, id, { travail: CHAMPS, metier: 'charpentier' })).etat;
    e = jours(ok(S.ordonner(e, J, { genre: 'afficher', babillardId: id })).etat, 1);
    expect(S.babillard(e, id).avis[0]!.pris).toEqual([]);
    expect(refus(S.preparerAvis(e, 'objet-1', { travail: CHAMPS }))).toBe('Ce babillard n’existe plus.');
    expect(refus(S.preparerAvis(e, id, { travail: { travaux: [] } }))).toBe('Choisis au moins un travail à faire.');
    for (let i = 0; i < 11; i++) e = ok(S.preparerAvis(e, id, { travail: CHAMPS })).etat;
    expect(refus(S.preparerAvis(e, id, { travail: CHAMPS }))).toMatch(/^Le panneau est plein/);
  });
});

describe('vivre à plusieurs', { timeout: 600000 }, () => {
  it('un grand pas vaut tous ses petits, à cinq comme seul', () => {
    let e = garnir(accueillant().e, { pain: 300 });
    for (let i = 0; i < 4; i++) e = embauche(e, {}, 2 + i);
    e = ok(S.creerChamp(e, rect(M.carteDe(e)!.depart.x + 20, M.carteDe(e)!.depart.y + 24, 10, 8), 'legumes')).etat;
    let petits = e;
    for (let i = 0; i < 60; i++) petits = S.avancer(petits, 0.5);
    expect(petits.simulation).toEqual(S.avancer(e, 30).simulation);
    verifierComptes(petits);
  });

  it('avec un ou deux ouvriers, deux années se passent sans que personne s’en aille', () => {
    for (const n of [1, 2]) {
      const a = jouerPatron(nouvelle(1), 96, n);
      expect(a.etat.simulation!.personnes.filter((p) => p.statut === 'solde')).toHaveLength(n);
      expect(a.santeMin).toBeGreaterThan(0.8);
      expect([...a.alertes.keys()].some((k) => k.startsWith('plainte:'))).toBe(false);
      verifierComptes(a.etat);
    }
  });
});
