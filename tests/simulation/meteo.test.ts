import { describe, expect, it, vi } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { JOURS_ANNEE, JOURS_SAISON } from '../../src/carte/contrat';
import { BOUE, FOUDRE, GELEE, METEO } from '../../src/simulation/donnees/meteo';
import { cielDeLAnnee, cielDu } from '../../src/simulation/meteo-ciel';
import { effetsDuTemps, geleeEnVue, sousUnToit } from '../../src/simulation/meteo';
import { periodesSeches } from '../../src/simulation/eau';
import { tempetesDe } from '../../src/simulation/usure';
import { ouvrir } from '../../src/simulation/monde';
import { avancee, marcher } from '../../src/simulation/gens';
import { peupler } from '../../src/jeu/interface/morceaux';
import { brancher, depart, jours, nouvelle, ok, pret, proches, rallier, rect, refus } from './joueur';
import { tracerPiece } from '../modele/outils';
import { verifierComptes } from './verifier';

brancher();
S.lecturesSeveres(true);
vi.setConfig({ testTimeout: 60_000 });

const allume = (e: EtatJeu): EtatJeu => ok(S.activerMeteo(ok(S.activerCultures(e)).etat)).etat;
/** Comme si la météo et le reste étaient là depuis longtemps. */
const rode = (e: EtatJeu): EtatJeu => { const s = e.simulation!; return { ...e, simulation: { ...s, pas: s.pas + 60 * 1440, meteo: { ...s.meteo!, depuis: 0 }, ...(s.cuisine && { cuisine: { ...s.cuisine, depuis: 0 } }), ...(s.usure && { usure: { ...s.usure, depuis: 0 } }) } }; };
const a = (e: EtatJeu, jour: number, heure: number): EtatJeu => ({ ...e, horloge: { ...e.horloge, jour, heure } });
/** Le premier jour de ce temps-là, à partir de la deuxième année. */
const trouver = (graine: number, voulu: (c: ReturnType<typeof cielDu>, j: number) => boolean, des = JOURS_ANNEE): number => { for (let j = des; j < des + 48 * 30; j++) if (voulu(cielDu(graine, j), j)) return j; throw new Error('introuvable'); };
const effets = (e: EtatJeu) => effetsDuTemps(ouvrir(e));
const maison = (e: EtatJeu, dx = 24, dy = 14): EtatJeu => {
  const d = M.carteDe(e)!.depart;
  const h = ok(tracerPiece(e, { x: d.x + dx, y: d.y + dy }, { x: d.x + dx + 4, y: d.y + dy + 4 }, { mur: 'bois', toit: 'chaume', sol: 'terre_battue' })).etat;
  return pret(ok(M.poserOuvertureAuPoint(h, 'porte', { x: d.x + dx + 2, y: d.y + dy + 4 }, 1, undefined, 'porte_planches')).etat);
};
const joueur = (e: EtatJeu) => e.simulation!.personnes[0]!;

describe('le calendrier du ciel', () => {
  it('le même pays, le même jour : toujours le même ciel ; un autre pays, un autre ciel', () => {
    const lu = (g: number) => JSON.stringify([0, 1, 2].map((n) => cielDeLAnnee(g, n)));
    const avant = lu(7);
    for (let g = 100; g < 160; g++) cielDeLAnnee(g, 0);
    expect(lu(7)).toBe(avant);
    expect(lu(8)).not.toBe(avant);
  });
  it('chaque saison a ses jours, sur 60 pays et 4 ans ; jamais de pluie pendant une période sèche ni de gros temps le premier printemps', () => {
    let gelees = 0;
    for (let g = 1; g <= 60; g++) for (let an = 0; an < 4; an++) {
      const ciel = cielDeLAnnee(g, an);
      expect(ciel).toHaveLength(JOURS_ANNEE);
      const n = (de: number, long: number, t: string): number => ciel.slice(de, de + long).filter((c) => c.temps === t).length;
      const [p, e, au, h] = [JOURS_SAISON.printemps, JOURS_SAISON.ete, JOURS_SAISON.automne, JOURS_SAISON.hiver];
      expect(n(0, p, 'orage')).toBe(an ? 1 : 0);
      expect(n(0, p, 'pluie')).toBe(an ? 3 : 4);
      expect(n(p, e, 'pluie')).toBe(2);
      expect([1, 2]).toContain(n(p, e, 'orage'));
      expect(n(p + e, au, 'pluie')).toBe(4);
      expect(n(p + e, au, 'orage')).toBe(1);
      expect(n(p + e + au, h, 'neige')).toBe(3);
      expect(ciel.slice(p + e + au).some((c) => c.temps === 'pluie' || c.temps === 'orage')).toBe(false);
      expect(ciel.slice(0, p + e + au).some((c) => c.temps === 'neige')).toBe(false);
      for (const s of periodesSeches(g, an)) for (let j = s.debut; j < s.fin; j++) expect(ciel[j - an * JOURS_ANNEE]!.temps).toBe('sec');
      for (const j of tempetesDe(g, an + 1)) if (!periodesSeches(g, an).some((s) => j >= s.debut && j < s.fin)) expect(ciel[j - an * JOURS_ANNEE]!.temps).toBe('tempete');
      for (const [j, c] of ciel.entries()) {
        expect(c.fin).toBeGreaterThan(c.debut);
        expect(c.fin).toBeLessThanOrEqual(24);
        if (c.gelee) { gelees++; expect(an).toBeGreaterThan(0); expect(j).toBeLessThan(p); expect(['beau', 'sec', 'tempete']).toContain(c.temps); }
      }
    }
    // Un printemps sur trois.
    expect(gelees / 180).toBeGreaterThan(0.22);
    expect(gelees / 180).toBeLessThan(0.45);
  });
});

describe('éteinte, ou toute neuve', () => {
  it('éteinte, rien ne change et rien ne se lit ; allumée deux fois, c’est la même', () => {
    const e = nouvelle(1);
    expect(S.lireMeteo(e)).toBeNull();
    expect(S.cielVu(e).force).toBe(0);
    const m = ok(S.activerMeteo(e)).etat;
    expect(ok(S.activerMeteo(m)).etat).toBe(m);
    expect(m.simulation!.meteo).toEqual({ depuis: 0 });
  });
  it('dix jours tranquilles dans un pays déjà commencé, même si le ciel prévoyait un orage ; puis une seule annonce', () => {
    const g = 3;
    const e = ok(S.activerMeteo(jours(depart(g), 14))).etat;
    for (let j = 0; j < 10; j++) for (const h of [2, 9, 15, 19]) {
      const x = effets({ ...a(e, 14 + j, h), simulation: { ...e.simulation!, pas: (14 + j) * 1440 + h * 60 } });
      expect([x.pluie, x.neige, x.abri, x.boue, x.dehors]).toEqual([false, false, false, false, 1]);
    }
    const dites = [0, 5, 9, 10, 12].map((j) => S.alertes({ ...a(e, 14 + j, 12), simulation: { ...e.simulation!, pas: (14 + j) * 1440 + 720 } }).filter((x) => x.id === 'meteo').length);
    expect(dites).toEqual([0, 0, 1, 1, 0]);
  });
  it('un jour ordinaire ne change rien du tout à la partie : même état, au champ `meteo` près', () => {
    const e = depart(5);
    const [sans, avec] = [jours(e, 8), jours(ok(S.activerMeteo(e)).etat, 8)];
    const { meteo: _m, ...reste } = avec.simulation!;
    expect(JSON.stringify({ ...avec, simulation: reste })).toBe(JSON.stringify(sans));
  });
  it('se sauvegarde, se relit, et accepte n’importe quoi à sa place', () => {
    const e = ok(S.activerMeteo(depart(2))).etat;
    const relu = (y: EtatJeu): EtatJeu => ok(M.deserialiser(M.serialiser(y))).etat;
    expect(relu(e).simulation!.meteo).toEqual(e.simulation!.meteo);
    for (const faux of [null, 3, [], {}, { depuis: 'hier' }]) {
      expect(relu({ ...e, simulation: { ...e.simulation!, meteo: faux as never } }).simulation!.meteo).toBeUndefined();
    }
  });
});

describe('l’annonce', () => {
  it('ce qu’on lit la veille est ce qui arrive', () => {
    const e = rode(allume(nouvelle(4)));
    for (let j = 48; j < 96; j++) {
      const demain = S.lireMeteo(a(e, j, 10))!.demain;
      expect(S.lireMeteo(a(e, j + 1, 0.5))!.aujourdhui).toEqual(demain);
    }
    const j = trouver(4, (c) => c.temps === 'orage');
    expect(S.lireMeteo(a(e, j - 1, 10))!.phrase).toMatch(/^Aujourd’hui, .*\. Demain, orage (l’après-midi|le soir)\.$/);
  });
});

describe('les gens', () => {
  const g = 6;
  const orage = trouver(g, (c) => c.temps === 'orage');
  const milieu = (j: number): number => (cielDu(g, j).debut + cielDu(g, j).fin) / 2;
  it('sous l’orage, qui a un toit s’y abrite, puis reprend son ordre ; la santé n’y perd rien', () => {
    let e = rode(allume(maison(nouvelle(g))));
    const s = proches(e, 'arbre', 1)[0]!;
    e = ok(S.ordonner(rallier(e, s), S.ID_JOUEUR, { genre: 'abattre', sauvageId: s.id })).etat;
    e = a(e, orage, cielDu(g, orage).debut - 0.5);
    e = S.avancer(e, 0.3);
    expect(joueur(e).activite.genre).toBe('travailler');
    e = S.avancer(a(e, orage, cielDu(g, orage).debut), 1.5);
    expect(joueur(e).activite.genre).toBe('s_abriter');
    expect(sousUnToit({ etat: e }, joueur(e))).toBe(true);
    expect(joueur(e).ordres).toHaveLength(1);
    expect(S.gens(e)[0]!.phrase).toBe('S’abrite du gros temps');
    expect(S.alertes(e).find((x) => x.id === 'orage')!.phrase).toMatch(/s’abrite.*reprendra vers \d+ h/);
    const sante = joueur(e).sante;
    e = S.avancer(e, cielDu(g, orage).fin - e.horloge.heure + 0.1);
    expect(joueur(e).activite.genre).not.toBe('s_abriter');
    expect(joueur(e).sante).toBeGreaterThanOrEqual(sante);
    verifierComptes(e);
  });
  it('sans toit, il continue, plus lentement : personne n’est jamais bloqué', () => {
    let e = rode(allume(nouvelle(g)));
    const s = proches(e, 'arbre', 1)[0]!;
    e = ok(S.ordonner(rallier(e, s), S.ID_JOUEUR, { genre: 'abattre', sauvageId: s.id })).etat;
    e = S.avancer(a(e, orage, cielDu(g, orage).debut), 1.5);
    expect(joueur(e).activite.genre).toBe('travailler');
    expect(effets(e).dehors).toBe(METEO.dehors.orage);
  });
  it('un petit ordre de marche au doigt se fait même sous l’orage', () => {
    let e = rode(allume(maison(nouvelle(g))));
    e = a(e, orage, milieu(orage));
    const p = joueur(e);
    e = S.avancer(ok(S.allerA(e, { x: p.x + 6, y: p.y })).etat, 0.1);
    expect(joueur(e).activite.genre).not.toBe('s_abriter');
  });
  it('la pluie ôte un dixième à l’ouvrage du dehors, rien à celui du dedans', () => {
    const pluie = trouver(g, (c) => c.temps === 'pluie' && c.debut > 7 && c.debut < 12);
    const beau = trouver(g, (c, j) => c.temps === 'beau' && cielDu(g, j - 1).temps !== 'orage' && cielDu(g, j - 1).temps !== 'tempete');
    let e = rode(allume(nouvelle(g)));
    const s = proches(e, 'arbre', 1)[0]!;
    e = ok(S.ordonner(rallier(e, s), S.ID_JOUEUR, { genre: 'abattre', sauvageId: s.id })).etat;
    e = { ...e, simulation: { ...e.simulation!, personnes: [{ ...joueur(e), x: s.x + 1, y: s.y }] } };
    const heure = Math.floor(cielDu(g, pluie).debut) + 1.5;
    const fait = (j: number): number => { const r = S.avancer(a(e, j, heure), 0.5); return r.simulation!.taches[0]!.fait; };
    expect(fait(pluie) / fait(beau)).toBeCloseTo(METEO.dehors.pluie, 1);
    expect(fait(pluie)).toBeLessThan(fait(beau));
  });
  it('la boue efface le gain d’un sentier, ralentit la charrette, et l’écran suit les règles', () => {
    const e0 = ok(S.activerSentiers(rode(allume(nouvelle(g))))).etat;
    const p = joueur(e0);
    const cote = M.carteDe(e0)!.cote;
    const cases = Array.from({ length: 24 }, (_, i) => [Math.floor(p.y) * cote + Math.floor(p.x) - 1 + i, 50]).flat();
    const e = { ...e0, simulation: { ...e0.simulation!, sentiers: { cases, jour: [] }, personnes: [{ ...p, x: Math.floor(p.x) + 0.5, y: Math.floor(p.y) + 0.5, chemin: [{ x: Math.floor(p.x) + 20.5, y: Math.floor(p.y) + 0.5 }] }] } };
    const boueux = trouver(g, (c, j) => c.temps === 'orage' && !['vent', 'pluie', 'orage', 'tempete'].includes(cielDu(g, j + 1).temps)) + 1;
    expect(effets(a(e, boueux, 9)).boue).toBe(true);
    expect(effets(a(e, boueux + 1, 9)).boue).toBe(false);
    const pas = (x: EtatJeu): number => { const m = ouvrir(x); const q = marcher(m, m.sim.personnes[0]!); return q.x - m.sim.personnes[0]!.x; };
    const [sec, colle] = [pas(a(e, boueux + 1, 9)), pas(a(e, boueux, 9))];
    expect(sec / colle).toBeCloseTo(1 / 0.85, 2);
    const demi = a(e, boueux, 9 + 0.5 / 60);
    expect((avancee(demi, ouvrir(demi), demi.simulation!.personnes[0]!).ou.x - e.simulation.personnes[0]!.x) / colle).toBeCloseTo(0.5, 1);
    expect(BOUE.charrette).toBe(1.2);
  });
});

describe('les champs', () => {
  const avecChamp = (g: number, culture: 'legumes' | 'raves', croissance: number): EtatJeu => {
    const e0 = rode(allume(nouvelle(g)));
    const d = M.carteDe(e0)!.depart;
    const e = ok(S.creerChamp(e0, rect(d.x + 8, d.y + 24, 8, 5), culture)).etat;
    return { ...e, simulation: { ...e.simulation!, parcelles: e.simulation!.parcelles.map((p) => ({ ...p, phase: 'pousse' as const, croissance, depuis: e.simulation!.pas - 6 * 1440 })) } };
  };
  const g = Array.from({ length: 40 }, (_, i) => i + 1).find((x) => cielDeLAnnee(x, 1).some((c) => c.gelee))!;
  const gel = 48 + cielDeLAnnee(g, 1).findIndex((c) => c.gelee);
  const apres = (e: EtatJeu): EtatJeu => S.avancer(a(e, gel, GELEE.heure - 0.5), 1);
  const soin = (e: EtatJeu): number => e.simulation!.parcelles[0]!.soin;
  it('la gelée tardive s’annonce deux jours avant, et n’ôte jamais plus d’un quart ; raves et plants avancés n’y perdent rien', () => {
    const jeune = avecChamp(g, 'legumes', 0);
    expect(geleeEnVue(ouvrir(a(jeune, gel - 3, 12)))).toBeNull();
    for (const [j, dit] of [[gel - 2, 'après-demain matin'], [gel - 1, 'demain matin']] as const) expect(S.alertes(a(jeune, j, 12)).find((x) => x.id.startsWith('gelee:'))!.phrase).toMatch(new RegExp(`Il va geler ${dit} : couvre ton champ de légumes avec 4 bottes de paille`));
    const perte = 1 - soin(apres(jeune)) / soin(jeune);
    expect(perte).toBeGreaterThan(0.2);
    expect(perte).toBeLessThanOrEqual(GELEE.perte + 0.02);
    expect(1 - soin(apres(avecChamp(g, 'legumes', 0.7)))).toBeLessThan(0.02);
    expect(1 - soin(apres(avecChamp(g, 'raves', 0)))).toBeLessThan(0.02);
    expect(S.gelDuChamp(a(avecChamp(g, 'raves', 0), gel - 1, 12), avecChamp(g, 'raves', 0).simulation!.parcelles[0]!.id)).toBeNull();
  });
  it('couvert de paille à temps, il ne perd rien ; la paille est comptée', () => {
    let e = avecChamp(g, 'legumes', 0.05);
    const s = e.simulation!;
    e = { ...e, simulation: { ...s, stocks: [{ ...s.stocks[0]!, contenu: { ...s.stocks[0]!.contenu, paille: 20 } }, ...s.stocks.slice(1)], bilan: { ...s.bilan, depart: { ...s.bilan.depart, paille: 20 } } } };
    const id = s.parcelles[0]!.id;
    expect(refus(S.couvrirChamp(a(e, gel - 6, 9), id))).toMatch(/Aucune gelée/);
    e = ok(S.couvrirChamp(a(e, gel - 2, 9), id)).etat;
    expect(S.gelDuChamp(e, id)).toMatchObject({ etat: 'demande', bottes: 4 });
    e = S.avancer(e, 6);
    expect(S.gelDuChamp(e, id)!.etat).toBe('couvert');
    expect(e.simulation!.bilan.utilise.paille).toBe(4);
    expect(ok(M.deserialiser(M.serialiser(e))).etat.simulation!.meteo).toEqual(e.simulation!.meteo);
    e = apres(e);
    expect(1 - soin(e)).toBeLessThan(0.02);
    expect(e.simulation!.meteo!.paille).toBeUndefined();
    verifierComptes(e);
  });
  it('la pluie juste avant le temps sec garde le champ humide deux jours ; un autre jour, elle n’écrit rien', () => {
    let trouve = 0;
    for (let q = 1; q < 200 && trouve < 3; q++) {
      const sec = periodesSeches(q, 1)[0];
      if (!sec || sec.debut % 48 < 14 || cielDu(q, sec.debut - 1).temps !== 'pluie') continue;
      trouve++;
      const e = S.avancer(a(avecChamp(q, 'legumes', 0.2), sec.debut - 1, cielDu(q, sec.debut - 1).debut), 2);
      expect(e.simulation!.parcelles[0]!.arrose).toBeGreaterThan(e.simulation!.pas + 1440);
    }
    expect(trouve).toBe(3);
  });
});

describe('le foin', () => {
  const pre = (g: number): EtatJeu => {
    const e = rode(ok(S.activerElevage(allume(nouvelle(g)))).etat);
    const d = M.carteDe(e)!.depart;
    return ok(S.creerPre(e, rect(d.x + 8, d.y + 24, 6, 6))).etat;
  };
  const poser = (e: EtatJeu, p: Partial<S.Pre>): EtatJeu => ({ ...e, simulation: { ...e.simulation!, elevage: { ...e.simulation!.elevage!, pres: e.simulation!.elevage!.pres.map((x) => ({ ...x, ...p })) } } });
  const g = 6;
  const pluie = trouver(g, (c, j) => c.temps === 'pluie' && c.debut > 12 && j % 48 > 14 && j % 48 < 36);
  it('la pluie sur le foin coupé en prend un tiers, une seule fois', () => {
    const e = poser(pre(g), { phase: 'seche', herbe: 0 });
    const sec = S.lireElevage(e)!.pres[0]!.bottes;
    const x = S.avancer(poser(a(e, pluie, cielDu(g, pluie).debut), { depuis: e.simulation!.pas - 60 }), 3);
    expect(x.simulation!.elevage!.pres[0]!.mouille).toBe(true);
    expect(S.lireElevage(x)!.pres[0]!.bottes).toBeCloseTo((sec * 2) / 3, 5);
    expect(S.lireElevage(x)!.pres[0]!.phrase).toMatch(/un tiers est perdu/);
  });
  it('la veille, l’alerte le dit, et à moitié sec on peut déjà le rentrer, un dixième de moins', () => {
    const e = pre(g);
    const x = a(poser(e, { phase: 'seche', herbe: 0, depuis: e.simulation!.pas - 30 * 60 }), pluie - 1, 10);
    expect(S.alertes(x).find((q) => q.id.startsWith('foin_pluie:'))!.phrase).toMatch(/^Pluie demain, et ton foin est coupé/);
    const y = S.avancer(x, 6);
    expect(y.simulation!.elevage!.pres[0]!.phase).toBe('pousse');
    expect(y.simulation!.bilan.recolte.fourrage).toBeCloseTo(S.lireElevage(e)!.pres[0]!.bottes * 0.9, 5);
    verifierComptes(y);
  });
  it('de lui-même, il ne fauche pas la veille de la pluie ; sur ordre, si', () => {
    const e = a(poser(pre(g), { phase: 'pousse', herbe: 1 }), pluie - 1, 9);
    expect(S.avancer(e, 1).simulation!.elevage!.pres[0]!.fait).toBe(0);
    const cle = `d:elevage/pre/${e.simulation!.elevage!.pres[0]!.id}`;
    expect(S.avancer(ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'reprendre', cle })).etat, 1).simulation!.elevage!.pres[0]!.fait).toBeGreaterThan(0);
  });
});

describe('le reste', () => {
  it('la foudre ne tombe que sur un arbre à l’écart, et laisse trois bûches bien comptées', () => {
    let vus = 0;
    for (let g = 1; g < 30 && vus < 3; g++) {
      const e0 = rode(allume(maison(nouvelle(g))));
      const j = trouver(g, (c) => c.temps === 'orage');
      const e = S.avancer(a(e0, j, cielDu(g, j).debut), 3);
      const { foudre } = e.simulation!.meteo!;
      if (!foudre) continue;
      vus++;
      expect(foudre.jour).toBe(j);
      expect(e.simulation!.bilan.recolte.bois ?? 0).toBeGreaterThanOrEqual(FOUDRE.bois);
      expect(S.alertes(e).some((x) => x.id === 'foudre')).toBe(true);
      verifierComptes(e);
    }
    expect(vus).toBe(3);
  });
  it('le jeu entier l’allume, dans un pays neuf comme dans un ancien', () => {
    expect(peupler(M.nouvellePartieCarte({ taille: 'petite', graine: 1 })).simulation!.meteo).toEqual({ depuis: 0 });
    const vieux = jours(depart(1), 20);
    expect(peupler(vieux).simulation!.meteo).toEqual({ depuis: 20 * 1440 });
  });
});
