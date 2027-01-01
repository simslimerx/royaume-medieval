import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { type IdMetier, METIERS } from '../../src/donnees/metiers';
import type { IdRessource } from '../../src/donnees/ressources';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import type { Contenu, Personne, Simulation } from '../../src/simulation/contrat';
import { creerApparence, NOUVEAUX_ROLES } from '../../src/rendu/personnages';
import { apparence } from '../../src/simulation/dessin';
import { BETES } from '../../src/simulation/donnees/attelage';
import { SANTE } from '../../src/simulation/donnees/besoins';
import { METIERS_A_LEUR_TOUR, METIERS_JOURNALIERS, TOUR, TOURS } from '../../src/simulation/donnees/embauche';
import { LECON, OUVRE } from '../../src/simulation/donnees/lecons';
import { AIDES, CARRIERE, EFFETS } from '../../src/simulation/donnees/metiers';
import { COLLETS, PECHE } from '../../src/simulation/donnees/peche';
import { accueillir, embaucher, joursAvantDepart, phrasePlainte, tenirLesContrats } from '../../src/simulation/embauche';
import { nouvellePersonne } from '../../src/simulation/gens';
import { aideDuMetier, allureFerree, chargesEnPlus, dureeDOutil, entrainDeFete, forceDe, gardeAuSel, gorgeesDOutre, metiersUtiles, minuteDesMetiers, noterOuvrage, specialiteDe, tenirMetiers } from '../../src/simulation/metiers';
import { type Monde, ajouterA, fermer, mettre, ouvrir, raccourcir, situer } from '../../src/simulation/monde';
import { type Travail, ouvrer, travailDe } from '../../src/simulation/travaux';
import { tracerPiece } from '../modele/outils';
import { accueillant, avec, brancher, depart, jours, nouvelle, ok, phrases, pret, rect, refus } from './joueur';
import { verifierComptes } from './verifier';

brancher();
S.lecturesSeveres(true);
vi.setConfig({ testTimeout: 60_000 });

const NOUVEAUX = Object.keys(AIDES) as IdMetier[];
const GRISES = (Object.keys(METIERS) as IdMetier[]).filter((x) => METIERS[x].attend !== undefined);
const avecSim = (e: EtatJeu, s: Partial<Simulation>): EtatJeu => ({ ...e, simulation: { ...e.simulation!, ...s } });
const allume = (e: EtatJeu): EtatJeu => ok(S.activerMetiers(e)).etat;
const lui = (e: EtatJeu, id: string): Personne => e.simulation!.personnes.find((p) => p.id === id)!;
const relue = (e: EtatJeu): EtatJeu => ok(M.deserialiser(M.serialiser(e)) as { ok: true; etat: EtatJeu }).etat;
const AUBIN = 'aubin';
/** Quelqu'un à la solde du joueur, tout près de lui. */
function avecAubin(e: EtatJeu, vocation: IdMetier, metiers: Personne['metiers'], plus: Partial<Personne> = {}): EtatJeu {
  const [j, { pas }] = [e.simulation!.personnes[0]!, e.simulation!];
  const q: Personne = { ...nouvellePersonne({ id: AUBIN, nom: 'Aubin', statut: 'solde', vocation, metiers, x: j.x + 1, y: j.y }), contrat: { salaire: 0, payeJusqua: pas, depuis: pas, abrite: pas }, ...plus };
  return avecSim(e, { personnes: [...e.simulation!.personnes.filter((p) => p.id !== AUBIN), q] });
}
/** De quoi travailler, dans un tas à terre ; le bilan suit. */
function donner(e: EtatJeu, contenu: Contenu, dx = 3): EtatJeu {
  const s = e.simulation!;
  const j = s.personnes[0]!;
  const recolte: Record<string, number> = { ...s.bilan.recolte };
  for (const [r, q] of Object.entries(contenu)) recolte[r] = (recolte[r] ?? 0) + q!;
  return avecSim(e, { stocks: [...s.stocks, { id: `don-${s.stocks.length}`, genre: 'sol', x: j.x + dx, y: j.y, contenu }], bilan: { ...s.bilan, recolte } });
}
/** Un objet du dehors, déjà bâti. */
function bati(e: EtatJeu, type: string, dx = 14, dy = 14): EtatJeu {
  const d = M.carteDe(e)!.depart;
  const p = ok(M.poserExterieur(e, { type, point: { x: d.x + dx, y: d.y + dy } })).etat;
  const x = p.exterieurs.at(-1)!;
  return avecSim(p, { faits: [...p.simulation!.faits!, { id: x.id, genre: 'exterieur', type, x: x.x, y: x.y, qualite: 1 }] });
}
/** Le monde à une heure donnée, pour essayer une règle seule. */
function monde(e: EtatJeu, heure = 12): Monde {
  const m = ouvrir(e);
  situer(m, Math.floor(M.jourDe(e)) * 1440 + heure * 60);
  return m;
}
const travail = (cle: string, genre: Travail['genre'], plus: Partial<Travail> = {}): Travail => ({ cle, genre, priorite: 2, x: 0, y: 0, portee: 1, heures: 10, fait: 0, ensemble: 1, ...plus });
/** Un chantier de ce type, tout juste ouvert. */
function chantier(m: Monde, type: string, etape: 'ouvrage' | 'toit' | 'fondations' = 'ouvrage'): string {
  ajouterA(m.sim.chantiers, { id: 'essai', genre: etape === 'ouvrage' ? 'exterieur' : 'maison', etape, fait: 0, total: 10, apporte: {}, priorite: 2, x: 0, y: 0, soin: 0, heures: 0, type } as unknown as Monde['sim']['chantiers'][number]);
  return 'c:essai';
}
/** Une minute d'ouvrage, comme la fait `travailler` : l'aide, l'ouvrage, puis les comptes. */
function minute(m: Monde, id: string, cle: string, heures = 1 / 60): void {
  const p = m.sim.personnes.find((x) => x.id === id)!;
  const t = travailDe(m, cle)!;
  ouvrer(m, t, heures * aideDuMetier(m, p, t), 1);
  const i = m.sim.personnes.findIndex((x) => x.id === id);
  mettre(m.sim.personnes, i, noterOuvrage(m, m.sim.personnes[i]!, t));
}
const recolte = (m: Monde, r: IdRessource): number => m.sim.bilan.recolte[r] ?? 0;

describe('éteints', () => {
  it('rien ne se lit ni ne s’écrit, et le pays vit pareil', () => {
    const e = nouvelle(1);
    expect(S.lireMetiers(e)).toBeNull();
    expect(S.carriereDe(e, S.ID_JOUEUR)).toBeNull();
    expect(refus(S.changerMetier(avecAubin(e, 'paysan', { paysan: 1 }), AUBIN, 'couvreur'))).toMatch(/pas encore ici/);
    const apres = jours(e, 2);
    expect(M.serialiser(apres)).not.toMatch(/metiersNouveaux|"heures":\{|tenue/);
    expect(forceDe(monde(avecAubin(e, 'soigneur', { soigneur: 1 })), 'soigneur')).toBe(0);
  });
  it('éteints, les journaliers viennent dans l’ordre d’avant', () => {
    expect(venus(accueillantRiche(), 9, false)).toEqual([...TOURS[TOUR.voie], ...TOURS[TOUR.voie]].slice(0, 9));
  });
  it('allumer deux fois ne change rien ; l’état se relit tel quel', () => {
    const e = allume(nouvelle(1));
    expect(ok(S.activerMetiers(e)).etat).toBe(e);
    const f = jours(e, 1);
    expect(relue(f).simulation).toEqual(f.simulation);
    verifierComptes(f);
  });
});

describe('ce que chacun change', () => {
  /** Combien de fois plus d'ouvrage qu'un homme ordinaire de la recette, dans le même temps. */
  const rythme = (metier: IdMetier, metiers: Personne['metiers'], quoi: (m: Monde) => Travail): [number, number] => {
    const [sans, m] = [false, true].map((on) => {
      const e = avecAubin(nouvelle(1), metier, metiers);
      return monde(on ? allume(e) : e);
    }) as [Monde, Monde];
    const mesure = (x: Monde): number => (x.sim.metiersNouveaux ? aideDuMetier(x, x.sim.personnes.at(-1)!, quoi(x)) : 1);
    return [mesure(sans), mesure(m)];
  };
  it.each<[IdMetier, number, (m: Monde) => Travail]>([
    ['couvreur', 4 / 3, (m) => travail(chantier(m, 'x', 'toit'), 'batir', { metier: 'charpentier' })],
    ['terrassier', 4 / 3, () => travail('e:x', 'creuser_terre')],
    ['terrassier', 4 / 3, (m) => travail(chantier(m, 'x', 'fondations'), 'batir', { metier: 'macon' })],
    ['puisatier', 2, (m) => travail(chantier(m, 'puits'), 'batir', { metier: 'macon' })],
    ['puisatier', 2, (m) => travail(chantier(m, 'roche/puits'), 'creuser', { metier: 'mineur' })],
    ['charron', 2, () => travail('h:1', 'fabriquer_outil')],
    ['tonnelier', 2, (m) => travail(chantier(m, 'tonneau'), 'batir', { metier: 'menuisier' })],
    ['cordier', 4 / 3, (m) => travail(chantier(m, 'roche/puits'), 'creuser', { metier: 'mineur' })],
  ])('%s : ×%f', (metier, fois, quoi) => {
    const t = quoi(monde(nouvelle(1)));
    const sien = t.metier ?? 'paysan';
    // À habileté égale, exactement le chiffre annoncé ; rien pour qui n'est pas du métier.
    expect(rythme(metier, { [sien]: 1, [metier]: 1 }, quoi)[0]).toBe(1);
    expect(rythme(metier, { [sien]: 1, [metier]: 1 }, quoi)[1]).toBeCloseTo(fois, 9);
    expect(rythme('paysan', { [sien]: 1 }, quoi)[1]).toBe(1);
    // Celui qui ne sait que son métier va aussi vite : il travaille de sa meilleure main. Un débutant n'en a que la moitié.
    expect(rythme(metier, { [metier]: 1 }, quoi)[1] * 0.7).toBeCloseTo(fois, 9);
    expect(rythme(metier, { [sien]: 1, [metier]: 0.5 }, quoi)[1]).toBeCloseTo(1 + (fois - 1) / 2, 9);
  });
  it('terrassier : dans le vrai jeu, il a remblayé ou creusé un tiers de plus en une journée', () => {
    const faire = (metiers: Personne['metiers']): number => {
      let e = ok(S.activerTerrassement(allume(avec(1).e))).etat;
      const d = M.carteDe(e)!.depart;
      e = avecAubin(e, 'terrassier', metiers);
      e = ok(S.terrasser(e, 'creuser', rect(d.x + 14, d.y + 14, 6, 6))).etat;
      e = avecSim(e, { personnes: e.simulation!.personnes.filter((p) => p.id === AUBIN || p.id === S.ID_JOUEUR).map((p) => (p.id === S.ID_JOUEUR ? { ...p, autonome: false } : p)) });
      e = S.avancer(e, 13);
      const t = e.simulation!.terrassement!;
      return [...t.canaux, ...t.fosses].length;
    };
    const [sans, sachant] = [faire({ paysan: 1 }), faire({ paysan: 1, terrassier: 1 })];
    expect(sans).toBeGreaterThan(3);
    expect(sachant / sans).toBeGreaterThan(1.15);
  });

  it.each<[IdMetier, string, IdRessource, number, number]>([
    ['charbonnier', 'charbon_bois', 'charbon_bois', 20, 26], ['tuilier', 'briques', 'briques', 9, 12], ['tuilier', 'tuiles', 'tuiles', 9, 12], ['chaufournier', 'chaux', 'chaux', 6, 8],
  ])('%s : %s', (metier, recette, r, seul, sachant) => {
    const cuire = (metiers: Personne['metiers']): number => {
      const f = S.RECETTES_FOUR[recette as S.IdRecetteFour];
      let e = ok(S.activerFours(allume(avec(1).e))).etat;
      e = bati(donner(e, { ...f.materiaux, ...(f.chaleur && { charbon_bois: f.chaleur }) }), f.atelier);
      e = avecSim(e, { personnes: e.simulation!.personnes.map((p) => ({ ...p, metiers: { ...p.metiers, ...metiers } })) });
      e = ok(S.lancerFournee(e, { objetId: e.exterieurs.at(-1)!.id, recette })).etat;
      for (let h = 0; h < 24 * 7 && e.simulation!.fours!.fournees.length; h++) e = S.avancer(e, 1);
      verifierComptes(e);
      return e.simulation!.bilan.fabrique[r] ?? 0;
    };
    // Ni plus, ni moins : l'avantage de ne rien casser ne se compte qu'une fois.
    expect([cuire({}), cuire({ [metier]: 1 })]).toEqual([seul, sachant]);
    expect(AIDES[metier]!.chiffre).toContain(`${sachant} `);
    expect(AIDES[metier]!.chiffre).toContain(` ${seul}`);
  });

  it('couvreur : un toit perd un quart de moins chaque jour', () => {
    const perte = (metiers: Personne['metiers']): number => {
      const m = monde(allume(avecAubin(nouvelle(1), 'couvreur', metiers)), 0);
      m.sim.usure = { depuis: 0, toits: [{ id: 'h', pieces: [], type: 'chaume', etat: 0.8 - 1 / 120, trous: 0 }], clotures: [], degats: [] };
      tenirMetiers(m);
      situer(m, 60);
      tenirMetiers(m); // une seule fois par jour
      return 0.8 - m.sim.usure.toits[0]!.etat;
    };
    expect(perte({ paysan: 1 })).toBeCloseTo(1 / 120, 9);
    expect(perte({ couvreur: 1 })).toBeCloseTo(0.75 / 120, 9);
  });
  it('charretier : charge et décharge deux fois plus vite, une charge de plus', () => {
    const minutes = (metiers: Personne['metiers']): number => {
      const m = monde(allume(avecAubin(nouvelle(1), 'charretier', metiers, { mene: { bete: 'b', avec: 'charrette' }, activite: { genre: 'porter', etape: 'livrer', attele: { bete: 'b', avec: 'charrette' }, reste: 20 / 60 } })));
      let n = 0;
      // Ce que fait `patienter`, après le métier.
      for (let reste = 1; reste > 1 / 60 + 1e-9; n++) {
        minuteDesMetiers(m);
        const p = m.sim.personnes.at(-1)!;
        reste = p.activite.reste!;
        mettre(m.sim.personnes, m.sim.personnes.length - 1, { ...p, activite: { ...p.activite, reste: reste - 1 / 60 } });
      }
      return n;
    };
    const [sans, sachant] = [minutes({ paysan: 1 }), minutes({ charretier: 1 })];
    expect(sans).toBe(20);
    expect(sachant).toBe(10);
    const m = monde(allume(nouvelle(1)));
    const p = { ...m.sim.personnes[0]!, mene: { bete: 'b', avec: 'charrette' as const } };
    expect([chargesEnPlus(m, p), chargesEnPlus(m, { ...p, metiers: { charretier: 1 } }), chargesEnPlus(m, { ...m.sim.personnes[0]!, metiers: { charretier: 1 } })]).toEqual([0, 1, 0]);
  });
  it('charretier : harnacher ne va pas plus vite', () => {
    const m = monde(allume(avecAubin(nouvelle(1), 'charretier', { charretier: 1 }, { mene: { bete: 'b', avec: 'bat' }, activite: { genre: 'porter', etape: 'aller', attele: { bete: 'b', avec: 'charrette' }, reste: 0.2 } })));
    minuteDesMetiers(m);
    expect(m.sim.personnes.at(-1)!.activite.reste).toBe(0.2);
  });
  it('maréchal-ferrant : le cheval, pas l’âne, un dixième de temps en moins', () => {
    const m = (x: IdMetier): Monde => monde(allume(avecAubin(nouvelle(1), x, { [x]: 1 })));
    expect([allureFerree(m('paysan'), 'cheval'), allureFerree(m('marechal_ferrant'), 'cheval'), allureFerree(m('marechal_ferrant'), 'ane')]).toEqual([1, 0.9, 1]);
  });
  it('bourrelier : la bête au travail se fatigue un quart de moins ; l’outre tient six gorgées', () => {
    const fatigue = (x: IdMetier): number => {
      const e = ok(S.activerAttelage(depart(1))).etat;
      const b = e.simulation!.attelage!.betes[0]!;
      const m = monde(allume(avecAubin(avecSim(e, { attelage: { ...e.simulation!.attelage!, betes: [{ ...b, meneur: AUBIN, fatigue: 0.5 }] } }), x, { [x]: 1 }, { mene: { bete: b.id, avec: 'bat' } })));
      tenirMetiers(m);
      return m.sim.attelage!.betes[0]!.fatigue;
    };
    expect(fatigue('paysan')).toBe(0.5);
    expect(0.5 - fatigue('bourrelier')).toBeCloseTo(BETES.ane.peine / 4, 9);
    const m = (x: IdMetier): Monde => monde(allume(avecAubin(nouvelle(1), x, { [x]: 1 })));
    expect([gorgeesDOutre(m('paysan'), 4), gorgeesDOutre(m('bourrelier'), 4)]).toEqual([4, 6]);
  });
  it('boucher : un tiers de viande en plus sur une prise, et le compte est juste', () => {
    const viande = (x: IdMetier): number => {
      const e = ok(S.activerPeche(depart(1))).etat;
      const s = e.simulation!;
      const j = s.personnes[0]!;
      const m = monde(allume(avecAubin(avecSim(e, {
        peche: { ...s.peche!, collets: [{ id: 'c1', x: j.x, y: j.y, depuis: 0, usure: 1, prise: { espece: 'lapin', pas: 0 } }] },
        taches: [{ id: 't1', genre: 'relever_collet', objetId: 'c1', priorite: 2, x: j.x, y: j.y, rayon: 0.2, heures: 0.2, fait: 0, produit: COLLETS.donne }],
      }), x, { [x]: 1 })));
      minute(m, S.ID_JOUEUR, 't:t1', 1);
      verifierComptes(fermer(m));
      expect(recolte(m, 'peaux')).toBe(0.25);
      return recolte(m, 'viande');
    };
    expect(viande('paysan')).toBe(0.25);
    expect(viande('boucher')).toBeCloseTo(0.25 * (4 / 3), 9);
  });
  it('fileuse et herboriste : plus de tissu du lin, plus d’herbes', () => {
    const cueillir = (culture: 'lin' | 'herbes', x: IdMetier): Contenu => {
      const e0 = ok(S.activerCultures(depart(1))).etat;
      const d = M.carteDe(e0)!.depart;
      const e = ok(S.creerChamp(e0, rect(d.x + 10, d.y + 24, 5, 5), 'legumes')).etat;
      const m = monde(allume(avecAubin(avecSim(e, { parcelles: e.simulation!.parcelles.map((p) => ({ ...p, culture, phase: 'mure' as const, croissance: 1 })) }), x, { [x]: 1 })));
      minute(m, S.ID_JOUEUR, `p:${m.sim.parcelles[0]!.id}`, 1);
      minute(m, S.ID_JOUEUR, `p:${m.sim.parcelles[0]!.id}`, 1);
      verifierComptes(fermer(m));
      if (culture === 'herbes') expect(m.sim.cuisine!.garde.herbes).toBeCloseTo(recolte(m, 'legumes'), 9);
      return m.sim.bilan.recolte;
    };
    const [lin, file] = [cueillir('lin', 'paysan'), cueillir('lin', 'fileuse')];
    expect(file.tissu! / lin.tissu!).toBeCloseTo(1.25, 9);
    expect(file.graines_plants).toBe(lin.graines_plants);
    expect(cueillir('herbes', 'herboriste').legumes! / cueillir('herbes', 'paysan').legumes!).toBeCloseTo(4 / 3, 9);
  });
  it('herboriste et soigneur : on guérit un quart plus vite, deux fois plus vite', () => {
    const guerison = (x: IdMetier, faim = 0): number => {
      const m = monde(allume(avecAubin(nouvelle(1), x, { [x]: 1 }, { sante: 0.5, besoins: { faim, sommeil: 0, froid: 0, repos: 0 } })));
      tenirMetiers(m);
      return m.sim.personnes.at(-1)!.sante - 0.5;
    };
    const ordinaire = 1 / SANTE.guerison / 24;
    expect(guerison('paysan')).toBe(0);
    expect(guerison('herboriste')).toBeCloseTo(ordinaire / 4, 12);
    expect(guerison('soigneur')).toBeCloseTo(ordinaire, 12);
    // Personne ne guérit le ventre vide.
    expect(guerison('soigneur', 1)).toBe(0);
    // Dans le vrai jeu, une journée au lit.
    const jour = (x: IdMetier): number => lui(S.avancer(allume(avecAubin(nouvelle(1), x, { [x]: 1 }, { sante: 0.5 })), 5), AUBIN).sante - 0.5;
    expect(jour('soigneur') / jour('paysan')).toBeCloseTo(2, 1);
  });
  it('saunier : au saloir, un quart plus longtemps ; ailleurs, rien', () => {
    const m = (x: IdMetier): Monde => monde(allume(avecAubin(nouvelle(1), x, { [x]: 1 })));
    expect([gardeAuSel(m('paysan'), 'viande', 'saloir'), gardeAuSel(m('saunier'), 'viande', 'saloir'), gardeAuSel(m('saunier'), 'poisson', 'saloir'), gardeAuSel(m('saunier'), 'viande', 'caisse'), gardeAuSel(m('saunier'), 'ble', 'saloir')]).toEqual([1, 1.25, 1.25, 1, 1]);
  });
  it('cordier : une ligne et un collet durent deux fois plus', () => {
    const e0 = ok(S.activerPeche(depart(1))).etat;
    const s = e0.simulation!;
    const j = s.personnes[0]!;
    const ligne = (x: IdMetier): number => {
      const m = monde(allume(avecAubin(avecSim(e0, { peche: { ...s.peche!, ligne: { usure: 0 } }, taches: [{ id: 't1', genre: 'pecher', priorite: 2, x: j.x, y: j.y, rayon: 0.3, heures: 1000, fait: 0, produit: {} }] }), x, { [x]: 1 })));
      let n = 0;
      while (m.sim.peche!.ligne && n < 200) { m.sim.peche = { ...m.sim.peche!, eaux: { reste: 2, pas: m.sim.pas } }; minute(m, S.ID_JOUEUR, 't:t1', 1); n++; }
      return n;
    };
    expect([ligne('paysan'), ligne('cordier')]).toEqual([PECHE.duree, PECHE.duree * 2 - 1]);
    const prises = (x: IdMetier): number => {
      const m = monde(allume(avecAubin(e0, x, { [x]: 1 })));
      for (let n = 0, usure = 0; ; n++) {
        if (usure >= COLLETS.duree) return n;
        m.sim.pas++;
        m.sim.peche = { ...m.sim.peche!, collets: [{ id: 'c', x: 0, y: 0, depuis: 0, usure: usure + 1, prise: { espece: 'lapin', pas: m.sim.pas } }] };
        tenirMetiers(m);
        usure = m.sim.peche!.collets[0]!.usure;
      }
    };
    expect([prises('paysan'), prises('cordier')]).toEqual([COLLETS.duree, COLLETS.duree * 2]);
  });
  it('ménestrel : la fête donne deux fois plus d’entrain', () => {
    const m = (x: IdMetier): Monde => monde(allume(avecAubin(nouvelle(1), x, { [x]: 1 })));
    expect([entrainDeFete(m('paysan')), entrainDeFete(m('menestrel'))]).toEqual([1, 2]);
  });
  it('intendant : il tient tous les panneaux, et dit ce qui manque', () => {
    const e0 = bati(nouvelle(1), 'babillard');
    const tenus = (x: IdMetier): S.Simulation['intendants'] => { const m = monde(allume(avecAubin(e0, x, { [x]: 1 }))); tenirMetiers(m); return m.sim.intendants; };
    expect(tenus('paysan')).toBeUndefined();
    expect(tenus('intendant')).toEqual({ [e0.exterieurs.at(-1)!.id]: AUBIN });
    const d = M.carteDe(e0)!.depart;
    const e = allume(avecAubin(ok(M.poserExterieur(e0, { type: 'puits', point: { x: d.x + 20, y: d.y + 20 } })).etat, 'intendant', { intendant: 1 }));
    expect(S.lireMetiers(e)!.intendant).toMatchObject({ id: AUBIN, nom: 'Aubin' });
    expect(S.lireMetiers(e)!.intendant!.phrase).toMatch(/^Il manque .*pierre.* pour finir tes chantiers\.$/);
    expect(S.lireMetiers(allume(e0))!.intendant).toBeUndefined();
  });
  it('armurier : l’acier et le bronze durent un quart de plus, pas le fer', () => {
    const heures = (x: IdMetier, qualite: 'fer' | 'acier'): number => {
      const e = ok(S.activerOutils(nouvelle(1))).etat;
      const s = e.simulation!;
      const m = monde(allume(avecAubin(avecSim(e, { outils: { ...s.outils!, liste: s.outils!.liste.map((o) => ({ ...o, qualite })) } }), x, { [x]: 1 })));
      // Chacun travaille avec le sien.
      m.sim.outils = { ...m.sim.outils!, liste: m.sim.outils!.liste.map((o) => ({ ...o, a: m.sim.personnes.at(-1)!.id })) };
      const t = travail('q:1', 'scier');
      const outil = m.sim.outils!.liste.find((o) => o.outil === 'hache')!;
      // Une minute d'usure, comme `userVraiOutil`.
      m.sim.outils = { ...m.sim.outils!, liste: m.sim.outils!.liste.map((o) => (o === outil ? { ...o, usure: 10 + 1 / 60 } : o)) };
      aideDuMetier(m, m.sim.personnes.at(-1)!, t);
      noterOuvrage(m, m.sim.personnes.at(-1)!, t);
      return (m.sim.outils!.liste.find((o) => o.id === outil.id)!.usure - 10) * 60;
    };
    expect(heures('paysan', 'acier')).toBeCloseTo(1, 6);
    expect(heures('armurier', 'acier')).toBeCloseTo(1 / 1.25, 6);
    expect(heures('armurier', 'fer')).toBeCloseTo(1, 6);
    const m = (x: IdMetier): Monde => monde(allume(avecAubin(nouvelle(1), x, { [x]: 1 })));
    expect([dureeDOutil(m('paysan'), 'acier'), dureeDOutil(m('armurier'), 'acier'), dureeDOutil(m('armurier'), 'bronze'), dureeDOutil(m('armurier'), 'fer')]).toEqual([400, 500, 500, 200]);
  });
  it('chaque chiffre annoncé est un vrai texte, et chacun des 28 a le sien', () => {
    expect(NOUVEAUX).toHaveLength(28);
    for (const x of NOUVEAUX) expect(AIDES[x]!.chiffre.length, x).toBeGreaterThan(8);
    expect(EFFETS.cordier).toBe(2);
  });
});

describe('le cuisinier', () => {
  const pays = (cuisiniers: Record<string, number>): EtatJeu => {
    const e = avecAubin(ok(S.activerCultures(nouvelle(1))).etat, 'charpentier', { charpentier: 1.05, paysan: 0.85 });
    return avecSim(e, { cuisine: { ...e.simulation!.cuisine!, cuisiniers } });
  };
  it('celui qu’on avait nommé le reste, avec toute son habileté', () => {
    const e = allume(pays({ [AUBIN]: 0.83 }));
    expect(e.simulation!.cuisine!.cuisiniers).toEqual({ [AUBIN]: 0.83 });
    expect(lui(e, AUBIN)).toMatchObject({ vocation: 'charpentier', metiers: { charpentier: 1.05, paysan: 0.85, cuisinier: 0.83 } });
    // Ce qu'il apprend au feu passe dans son métier.
    const m = monde(avecSim(e, { cuisine: { ...e.simulation!.cuisine!, cuisiniers: { [AUBIN]: 0.9 } } }));
    tenirMetiers(m);
    expect(m.sim.personnes.at(-1)!.metiers.cuisinier).toBe(0.9);
    expect(relue(e).simulation).toEqual(e.simulation);
  });
  it('engagé ou devenu cuisinier, il se met au fourneau ; il réussit mieux qu’un autre et tire plus de rations', () => {
    const m = monde(allume(pays({})));
    const venu: Personne = { ...nouvellePersonne({ id: 'josse', nom: 'Josse', statut: 'libre', vocation: 'cuisinier', metiers: { cuisinier: 1.05 }, x: 0, y: 0 }), venue: { etape: 'attendre', sortie: { x: 0, y: 0 }, depuis: 0 } };
    ajouterA(m.sim.personnes, venu);
    expect(embaucher(m, venu, 0)).toBeNull();
    expect(m.sim.cuisine!.cuisiniers).toEqual({ josse: 1.05 });
    const e = ok(S.changerMetier(allume(pays({})), AUBIN, 'cuisinier')).etat;
    expect(e.simulation!.cuisine!.cuisiniers).toEqual({ [AUBIN]: 0.5 });
    // Il quitte la cuisine : la charge s'en va, le savoir reste.
    const f = ok(S.changerMetier(e, AUBIN, 'charpentier')).etat;
    expect(f.simulation!.cuisine!.cuisiniers).toEqual({});
    expect(lui(f, AUBIN).metiers).toMatchObject({ cuisinier: 0.5, charpentier: 1.05 });
  });
  it('mieux que sans lui : une marmite demande moins de légumes', () => {
    const legumes = (cuisiniers: Record<string, number>): number => {
      const e0 = donner(pays(cuisiniers), { legumes: 200, bois: 40 }, 1);
      const d = M.carteDe(e0)!.depart;
      let e = ok(tracerPiece(e0, { x: d.x + 18, y: d.y + 16 }, { x: d.x + 23, y: d.y + 21 }, { mur: 'bois', toit: 'chaume', sol: 'terre_battue' })).etat;
      e = ok(M.poserMeuble(e, { type: 'foyer', point: { x: d.x + 20, y: d.y + 17 } })).etat;
      e = allume(pret(e));
      const m = monde(e);
      const [p, foyer] = [m.sim.personnes.at(-1)!, m.sim.stocks.find((s) => s.genre === 'foyer')!];
      m.sim.stocks = m.sim.stocks.map((s) => (s === foyer ? { ...s, contenu: { bois: 5 } } : s));
      m.sim.cuisine = { ...m.sim.cuisine!, commandes: [{ id: 'k', recette: 'soupe', rations: 4, pour: p.id, feu: foyer.id, heures: 1, fait: 0 }] };
      const avant = m.sim.bilan.mange.legumes ?? 0;
      minute(m, p.id, 'u:k', 5);
      return (m.sim.bilan.mange.legumes ?? 0) - avant;
    };
    const [sans, avecLui] = [legumes({}), legumes({ [AUBIN]: 1 })];
    expect(sans).toBeGreaterThan(0);
    expect(sans / avecLui).toBeCloseTo(1.3, 5);
  });
});

/** De quoi loger et nourrir bien du monde, tout l'été. */
function accueillantRiche(): EtatJeu {
  let e = accueillant(1);
  const d = M.carteDe(e)!.depart;
  for (const dy of [14, 20]) e = ok(M.poserExterieur(e, { type: 'hutte_branches', point: { x: d.x + 14, y: d.y + dy } })).etat;
  return donner(pret(e), { pain: 4000 });
}
/** Les métiers des journaliers qui se présentent l'un après l'autre, sans qu'on en engage aucun. */
function venus(e: EtatJeu, n: number, on = true): IdMetier[] {
  const m = monde(on ? allume(e) : e, 10);
  situer(m, 8 * 1440 + 600);
  const res: IdMetier[] = [];
  for (let i = 0; i < n; i++) {
    m.sim.venus = { nombre: i, pas: -1e9 };
    accueillir(m);
    const p = m.sim.personnes.at(-1)!;
    expect(p.venue, `journalier ${i}`).toBeDefined();
    expect(p.metiers[p.vocation]).toBeGreaterThanOrEqual(1);
    res.push(p.vocation);
    raccourcir(m.sim.personnes, m.sim.personnes.length - 1);
  }
  return res;
}
describe('les journaliers', () => {
  const riche = (): EtatJeu => {
    let e = ok(S.activerPeche(ok(S.activerFours(ok(S.activerAttelage(ok(S.activerOutils(ok(S.activerCultures(accueillantRiche())).etat)).etat)).etat)).etat)).etat;
    for (const [i, t] of (['bas_fourneau', 'meule_charbon', 'meule_briques', 'babillard'] as const).entries()) e = bati(e, t, 6 + i * 6, 32);
    const a = e.simulation!.attelage!;
    return avecSim(e, { attelage: { ...a, betes: [...a.betes, { ...a.betes[0]!, id: 'bayard', espece: 'cheval' }] } });
  };
  it('une fois sur deux un métier utile à ce que l’on possède ; un charpentier passe encore', () => {
    const l = venus(riche(), 40);
    const [avant, utiles] = [l.filter((_, i) => i % 2 === 0), l.filter((_, i) => i % 2 === 1)];
    expect(avant.slice(0, TOURS[TOUR.voie].length)).toEqual(TOURS[TOUR.voie]);
    expect(avant.filter((x) => x === 'charpentier').length).toBeGreaterThanOrEqual(2);
    expect(utiles).toEqual(expect.arrayContaining(['fondeur', 'marechal_ferrant', 'charbonnier', 'tuilier', 'chaufournier', 'charretier', 'bourrelier', 'charron', 'intendant']));
    expect(utiles.filter((x) => (TOURS[TOUR.voie] as readonly string[]).includes(x))).toEqual([]);
    expect(l.filter((x) => GRISES.includes(x))).toEqual([]);
  });
  it('rien à son service : la liste d’avant, entière', () => {
    const l = venus(accueillantRiche(), 28);
    expect(new Set(l)).toEqual(new Set(TOURS[TOUR.voie]));
  });
  describe.each(['garder', 'ouvrage', 'paysan'] as const)('les trois voies : %s', (voie) => {
    const choisie = TOUR.voie;
    beforeAll(() => { TOUR.voie = voie; });
    afterAll(() => { TOUR.voie = choisie; });
    it('les premiers d’un pays neuf restent les mêmes, puis chacun à son tour', () => {
      expect(venus(accueillantRiche(), 9, false)).toEqual([...TOURS[voie], ...TOURS[voie]].slice(0, 9));
      expect(TOURS[voie].slice(0, 7)).toEqual(METIERS_JOURNALIERS);
      expect(new Set(venus(accueillantRiche(), 64))).toEqual(new Set(TOURS[voie]));
    });
    it('un ouvrage qui attend l’un des cinq', () => {
      for (const [metier, type] of [['menuisier', 'table_ronde'], ['brodeur', 'fauteuil_brode'], ['vannier', 'panier'], ['ebeniste', 'commode'], ['doreur', 'baldaquin']] as const) {
        const e = allume(accueillantRiche());
        const d = M.carteDe(e)!.depart;
        const r = Array.from({ length: 400 }, (_, i) => M.poserMeuble(e, { type, point: { x: d.x + 4 + (i % 20), y: d.y + 4 + Math.floor(i / 20) }, angle: 0 })).find((x) => x.ok)!;
        const q = S.avancer(ok(r).etat, 0.1);
        expect(metiersUtiles(monde(e)).includes(metier)).toBe(false);
        expect(metiersUtiles(monde(q)).includes(metier), `${voie}, ${metier}`).toBe(voie === 'ouvrage');
        expect(venus(q, 28).includes(metier)).toBe(true);
      }
    });
    it('le paysan : aussi souvent qu’avant, ou non', () => {
      // Avec le forgeron qui s'ajoute au tour.
      const part = (l: readonly IdMetier[]): number => l.filter((x) => x === 'paysan').length / (l.length + 1);
      if (voie === 'garder') expect(part(TOURS[voie])).toBeLessThan(part(METIERS_JOURNALIERS)); else expect(part(TOURS[voie])).toBe(part(METIERS_JOURNALIERS));
      expect(METIERS_A_LEUR_TOUR.every((x) => TOURS[voie].includes(x as never) === (voie !== 'ouvrage'))).toBe(true);
    });
  });
  it('celui qui est déjà en route garde son métier, et qui est engagé aussi', () => {
    const m = monde(allume(accueillantRiche()), 10);
    situer(m, 8 * 1440 + 600);
    accueillir(m);
    const lui = m.sim.personnes.at(-1)!;
    const e = avecAubin(avecSim(accueillantRiche(), { metiersNouveaux: true, personnes: m.sim.personnes }), 'potier', { potier: 1 });
    const q = relue(e).simulation!.personnes;
    expect(q.find((p) => p.id === lui.id)!.vocation).toBe(lui.vocation);
    expect(q.find((p) => p.id === AUBIN)!.vocation).toBe('potier');
  });
  it('un métier que l’on a déjà ne revient pas', () => {
    const e = avecAubin(riche(), 'fondeur', { fondeur: 1.05 });
    expect(metiersUtiles(monde(allume(e)))).not.toContain('fondeur');
    expect(metiersUtiles(monde(allume(riche())))).toContain('fondeur');
  });
  it('un journalier nouveau se présente, s’engage et se relit', () => {
    const m = monde(allume(avecSim(riche(), { venus: { nombre: 1, pas: -1e6 } })), 10);
    situer(m, 8 * 1440 + 600);
    accueillir(m);
    const p = m.sim.personnes.at(-1)!;
    expect(NOUVEAUX).toContain(p.vocation);
    const e = fermer(m);
    expect(relue(e).simulation).toEqual(e.simulation);
    tenirLesContrats(m);
    expect(phrases(avecSim(e, { personnes: e.simulation!.personnes.map((q) => (q.id === p.id ? { ...q, venue: { ...q.venue!, etape: 'attendre' as const, attente: { x: q.x, y: q.y } } } : q)) }))).toContain(`${p.nom}, ${METIERS[p.vocation].nom}, cherche du travail : va lui parler.`);
  });
});

it('on parle d’une fileuse au féminin, d’un homme au masculin', () => {
  const dit = (nom: string): string[] => {
    const m = monde(allume(avecAubin(nouvelle(1), 'fileuse', { fileuse: 1 }, { nom })));
    const p = m.sim.personnes.at(-1)!;
    return [phrasePlainte(m, { ...p, contrat: { ...p.contrat!, plainte: { raison: 'impaye', depuis: m.sim.pas } } })!, (() => {
      m.sim.pas = 1440 * 10;
      m.sim.pieces = 0;
      const las = { ...p, contrat: { ...p.contrat!, salaire: 5, payeJusqua: 0, abrite: m.sim.pas, plainte: { raison: 'impaye' as const, depuis: 0 } } };
      expect(joursAvantDepart(m, las)).toBe(0);
      mettre(m.sim.personnes, m.sim.personnes.length - 1, las);
      tenirLesContrats(m);
      return m.sim.personnes.at(-1)!.venue!.motif!;
    })()];
  };
  expect(dit('Margot')).toEqual(['Margot n’est pas payée et travaille mal : paie-la, ou elle partira dans 3 jours.', 'Margot s’en va : elle n’était pas payée.']);
  expect(dit('Aubin')).toEqual(['Aubin n’est pas payé et travaille mal : paie-le, ou il partira dans 3 jours.', 'Aubin s’en va : il n’était pas payé.']);
});

describe('spécialité et tablier', () => {
  it('à la soixantième minute, pas avant, il met le tablier de son ouvrage ; à quarante heures, c’est sa spécialité', () => {
    const m = monde(allume(avecAubin(nouvelle(1), 'charpentier', { charpentier: 1, paysan: 0.8 })));
    const t = travail('e:x', 'creuser_terre');
    let p = m.sim.personnes.at(-1)!;
    const faire = (n: number, x = t): void => { for (let i = 0; i < n; i++) { aideDuMetier(m, p, x); p = noterOuvrage(m, p, x); } };
    faire(59);
    expect(p.tenue).toBeUndefined();
    expect(apparence(p).role).toBe('charpentier');
    faire(1);
    expect([p.tenue, apparence(p).role]).toEqual(['terrassier', 'terrassier']);
    // Un coup de main ne le change pas.
    faire(10, travail('p:x', 'becher'));
    expect(p.tenue).toBe('terrassier');
    faire(39 * 60 - 1);
    expect(specialiteDe(p)).toBeNull();
    faire(1);
    expect(specialiteDe(p)).toEqual({ metier: 'terrassier', heures: CARRIERE.specialiste });
    faire(41 * 60, travail('t:x', 'abattre'));
    expect(specialiteDe(p)!.metier).toBe('bucheron');
    const e = avecSim(fermer(m), { personnes: [m.sim.personnes[0]!, p] });
    expect(S.carriereDe(e, AUBIN)).toMatchObject({ metier: 'charpentier', nom: 'charpentier', tenue: 'bucheron', specialite: { metier: 'bucheron', nom: 'bûcheron' } });
    expect(relue(e).simulation).toEqual(e.simulation);
  });
  it('le joueur change de tablier et reste reconnaissable', () => {
    const p = { ...nouvelle(1).simulation!.personnes[0]!, tenue: 'charbonnier' as const };
    expect(apparence(p)).toMatchObject({ role: 'charbonnier', joueur: true });
  });
  it('chaque métier utile du chapitre 4 porte sa propre tenue', () => {
    const p = nouvelle(1).simulation!.personnes[0]!;
    const utiles = Object.keys(AIDES) as IdMetier[];
    expect(utiles).toHaveLength(28);
    for (const id of NOUVEAUX_ROLES) expect(utiles).toContain(id);
    for (const id of utiles) expect(apparence({ ...p, id: 'autre', statut: 'solde', tenue: id }).role, id).toBe(id === 'fromager' ? 'cuisinier' : id);
  });
  it('un tablier de femme ne change pas l’allure du joueur : même corps, chapeau et foulard rouges', () => {
    const p = nouvelle(1).simulation!.personnes[0]!;
    const vu = (tenue: IdMetier) => { const a = creerApparence(apparence({ ...p, tenue })); return { taille: a.taille, robe: a.robe, coupe: a.coupe, barbe: a.barbe, coiffe: a.coiffe, coiffeT: a.coiffeT, ruban: a.ruban, foulard: a.foulard }; };
    const paysan = vu('paysan');
    expect(paysan.foulard).toBe(true);
    for (const t of ['fileuse', 'tisserand', 'herboriste', 'cuisinier'] as const) expect(vu(t), t).toEqual(paysan);
  });
  it('une leçon n’est pas un ouvrage', () => {
    const m = monde(allume(nouvelle(1)));
    const p = m.sim.personnes[0]!;
    expect(noterOuvrage(m, p, travail('i:x', 'apprendre'))).toBe(p);
  });
  it('en pratiquant, on devient maître : l’ouvrage, ou la présence quand le métier n’en a pas', () => {
    const m = monde(allume(avecAubin(nouvelle(1), 'terrassier', { terrassier: 1, soigneur: 1 })));
    let p = m.sim.personnes.at(-1)!;
    const t = travail('e:x', 'creuser_terre');
    for (let i = 0; i < 301 * 60; i++) { aideDuMetier(m, p, t); p = noterOuvrage(m, p, t); }
    expect(p.metiers.terrassier).toBe(1.3);
    const n = monde(allume(avecAubin(nouvelle(1), 'soigneur', { soigneur: 1 }, { sante: 0.4 })));
    tenirMetiers(n);
    expect(n.sim.personnes.at(-1)).toMatchObject({ heures: { soigneur: 0.25 } });
    expect(n.sim.personnes.at(-1)!.metiers.soigneur).toBeGreaterThan(1);
    expect(n.sim.personnes.at(-1)!.tenue).toBeUndefined();
  });
});

describe('changer de métier, apprendre', () => {
  it('il repart débutant dans le nouveau, garde l’ancien, et se fait la main', () => {
    const e = allume(avecAubin(nouvelle(1), 'charpentier', { charpentier: 1.2 }, { tenue: 'charpentier', heures: { charpentier: 50 } }));
    const f = ok(S.changerMetier(e, AUBIN, 'couvreur')).etat;
    expect(lui(f, AUBIN)).toMatchObject({ vocation: 'couvreur', metiers: { charpentier: 1.2, couvreur: 0.5 }, heures: { charpentier: 50 } });
    expect(lui(f, AUBIN).tenue).toBeUndefined();
    // Revenir ne lui fait rien perdre.
    expect(lui(ok(S.changerMetier(f, AUBIN, 'charpentier')).etat, AUBIN).metiers.charpentier).toBe(1.2);
    const m = monde(f);
    const t = travail(chantier(m, 'x', 'toit'), 'batir', { metier: 'charpentier' });
    let p = m.sim.personnes.at(-1)!;
    for (let i = 0; i < 600; i++) { aideDuMetier(m, p, t); p = noterOuvrage(m, p, t); }
    expect(p.metiers.couvreur).toBeCloseTo(0.6, 5);
  });
  it('les refus se disent', () => {
    const e = allume(avecAubin(nouvelle(1), 'charpentier', { charpentier: 1 }));
    expect(refus(S.changerMetier(e, AUBIN, 'charpentier'))).toBe('C’est déjà son métier.');
    expect(refus(S.changerMetier(e, S.ID_JOUEUR, 'couvreur'))).toMatch(/leçon/);
    expect(refus(S.changerMetier(e, 'personne', 'couvreur'))).toMatch(/ne travaille pas pour toi/);
    for (const x of GRISES) expect(refus(S.changerMetier(e, AUBIN, x)), x).toContain(`il attend ${METIERS[x].attend}`);
    const loin = avecSim(e, { personnes: e.simulation!.personnes.map((p) => (p.id === AUBIN ? { ...p, x: p.x + 60 } : p)) });
    expect(refus(S.changerMetier(loin, AUBIN, 'couvreur'))).toBe('Il n’entend pas : approche-toi.');
  });
  it.each(NOUVEAUX)('leçon : %s', (x) => {
    const e0 = avecAubin(allume(ok(S.activerOutils(nouvelle(1))).etat), x, { paysan: 0.85, ...AIDES[x]!.connait, [x]: 1.05 });
    const e = avecSim(e0, { pieces: 200 });
    const o = S.lecons(e).find((l) => l.metier === x)!;
    expect(o).toMatchObject({ personneId: AUBIN, pieces: METIERS[x].salaire * LECON.salaires, faisable: true, ouvre: `Tu pourras ${OUVRE[x]}.` });
    const m = monde(ok(S.prendreLecon(e, AUBIN, x)).etat);
    m.sim.lecons = { ...m.sim.lecons!, enCours: { ...m.sim.lecons!.enCours!, fait: LECON.heures } };
    const f = S.avancer(fermer(m), 1 / 30);
    expect(lui(f, S.ID_JOUEUR).metiers[x]).toBeCloseTo(LECON.habilete, 2);
    expect(phrases(f).some((y) => y.includes(METIERS[x].lui ?? METIERS[x].nom))).toBe(true);
  });
});

describe('la liste des métiers', () => {
  it('les onze grisés disent ce qu’ils attendent, et personne ne les sait', () => {
    const v = S.lireMetiers(allume(nouvelle(1)))!;
    expect(v.metiers).toHaveLength(Object.keys(METIERS).length);
    const gris = v.metiers.filter((x) => x.grise);
    expect(gris.map((x) => x.id)).toEqual(GRISES);
    expect(gris).toHaveLength(11);
    expect(gris.find((x) => x.id === 'fauconnier')!.raison).toBe('attend le faucon, avec le château');
    for (const x of gris) expect([x.utile, x.gens], x.id).toEqual([false, []]);
    for (const x of NOUVEAUX) expect(v.metiers.find((y) => y.id === x)!.dit, x).toMatch(/^(Il|Elle) .*\.$/);
    // Chaque métier que l'on peut avoir dit ce qu'il fait, sauf le pêcheur, qui n'a pas encore d'ouvrage à lui ; un chiffre, seulement pour ceux qui changent un ouvrage.
    for (const x of v.metiers) expect([!!x.dit, !!x.chiffre], x.id).toEqual([!x.grise && x.id !== 'pecheur', NOUVEAUX.includes(x.id)]);
  });
  it('une partie allumée vit plusieurs jours sans rien perdre', () => {
    let e = avecAubin(donner(pret(ok(S.activerPeche(ok(S.activerOutils(ok(S.activerCultures(accueillantRiche())).etat)).etat)).etat), { bois: 30 }), 'cuisinier', { cuisinier: 1.05, paysan: 0.85 });
    const d = M.carteDe(e)!.depart;
    e = allume(ok(S.creerChamp(e, rect(d.x + 22, d.y + 24, 8, 8), 'legumes')).etat);
    for (let i = 0; i < 8; i++) { e = S.avancer(e, 12); verifierComptes(e); }
    expect(relue(e).simulation).toEqual(e.simulation);
    expect(Object.keys(lui(e, AUBIN).heures ?? {}).length).toBeGreaterThan(0);
  });
});
