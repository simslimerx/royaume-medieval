import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import { auRang, regler, unVillage } from '../../src/jeu/banc/village';
import { domaine, familles } from '../../src/jeu/banc/domaine';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import type { Personne } from '../../src/simulation/contrat';
import { DEBUT_HIVER } from '../../src/simulation/provisions';
import { tracerPiece } from '../modele/outils';
import { avecSim } from './ferme';
import { avec, ok, pret, rect } from './joueur';

/** Le haut de la carte dit une alerte grave en deux lignes courtes : chacune ici, avec sa vraie cause et ses vrais chiffres. */
beforeAll(() => { M.brancherCarte(generateur, climatPour); S.lecturesSeveres(true); });

const MOI = 'joueur';
const aJour = (e: EtatJeu, jour: number): EtatJeu => avecSim({ ...e, horloge: { ...e.horloge, jour, heure: 10 } }, { pas: jour * 1440 + 600, grace: 0 });
const deuxJours = DEBUT_HIVER - 2;
/** Tout ce qu'il a, en un seul tas. */
const reserve = (e: EtatJeu, contenu: object): EtatJeu => avecSim(e, { stocks: e.simulation!.stocks.map((s, i) => ({ ...s, contenu: i ? {} : contenu })) as never, personnes: e.simulation!.personnes.map((p) => ({ ...p, porte: {} })) });
const lui = (e: EtatJeu, plus: Partial<Personne>, id = MOI): EtatJeu => avecSim(e, { personnes: e.simulation!.personnes.map((p) => (p.id === id ? { ...p, ...plus, besoins: { ...p.besoins, ...plus.besoins } } : p)) });
/** Un ouvrier de plus, à ses côtés. */
const avecOuvrier = (e: EtatJeu, nom: string, plus: Partial<Personne> = {}): EtatJeu => { const p = e.simulation!.personnes[0]!; return avecSim(e, { personnes: [...e.simulation!.personnes, { ...p, id: 'ouvrier', nom, statut: 'solde', ...plus, besoins: { ...p.besoins, ...plus.besoins } } as Personne] }); };
const maison = (porte = true): EtatJeu => {
  const { e, d } = avec();
  const r = ok(tracerPiece(e, { x: d.x + 6, y: d.y + 6 }, { x: d.x + 11, y: d.y + 10 }));
  const q = porte ? ok(M.poserOuvertureAuPoint(r.etat, 'porte', { x: d.x + 8, y: d.y + 6 }, 2)).etat : r.etat;
  return pret(q);
};
const grave = (e: EtatJeu, id: string): S.Alerte => {
  const a = S.alertes(e).find((x) => x.id.startsWith(id));
  expect(a, `${id} : ${S.alertes(e).map((x) => `${x.niveau} ${x.id}`).join(', ')}`).toBeDefined();
  expect(a!.niveau).toBe('grave');
  return a!;
};
const court = (e: EtatJeu, id: string): string => { const { court: c } = grave(e, id); return `${c?.titre} / ${c?.etat}`; };

describe('manger', () => {
  it('plus rien, moins d’un jour, un jour', () => {
    const { e } = avec();
    expect(court(reserve(e, { bois: 30 }), 'nourriture')).toBe('Rien à manger / Cherche des vivres');
    expect(court(reserve(e, { bois: 30, legumes: 0.6 }), 'nourriture')).toBe('Fin des vivres / Moins d’un jour');
    expect(court(reserve(e, { bois: 30, legumes: 1.9 }), 'nourriture')).toBe('1 jour de vivres / Il en faut vite');
  });
  it('trop peu pour l’hiver : les chiffres de la phrase', () => {
    const a = grave(aJour(reserve(avec().e, { bois: 30, legumes: 11 }), deuxJours), 'provisions');
    const [, faut] = /il faut (\d+) jours/.exec(a.phrase)!;
    const [, a_] = /Tu en as (\d+)/.exec(a.phrase)!;
    expect(a.court).toEqual({ titre: 'Peu de vivres', etat: `${a_} / ${faut} jours` });
  });
});

describe('la maison avant l’hiver', () => {
  it('pas de toit, pas de porte', () => {
    expect(court(aJour(avec().e, deuxJours), 'toit')).toBe('Pas de toit / Hiver dans 2 jours');
    expect(court(aJour(avec().e, DEBUT_HIVER + 1), 'toit')).toBe('Pas de toit / C’est l’hiver');
    expect(court(aJour(maison(false), deuxJours), 'toit')).toBe('Pas de porte / Hiver dans 2 jours');
  });
  it('un toit commencé : ce que l’on a, sur ce qu’il faut', () => {
    const { e, d } = avec();
    const trace = ok(tracerPiece(e, { x: d.x + 6, y: d.y + 6 }, { x: d.x + 11, y: d.y + 10 })).etat;
    const q = aJour(ok(M.poserOuvertureAuPoint(trace, 'porte', { x: d.x + 8, y: d.y + 6 }, 2)).etat, deuxJours);
    const a = grave(reserve(q, { bois: 5, paille: 3 }), 'toit');
    const [, la, faut] = /^(\d+) \/ (\d+) \S/.exec(a.court!.etat)!.map(Number) as [number, number, number];
    expect(a.court!.titre).toBe('Toit pas fini');
    expect(a.phrase).toContain(`il manque ${faut - la} `);
    expect(court(reserve(q, { bois: 900, paille: 900, pierre: 900, planches: 900, clous: 900 }), 'toit')).toMatch(/^Toit pas fini \/ (Mets-le en priorité|Encore \d+ jours?)$/);
  });
  it('pas de feu, avec son bouton ; un feu commencé ; trop peu de bois', () => {
    const e = aJour(maison(), deuxJours);
    expect(court(e, 'feu')).toBe('Pas de feu / Hiver dans 2 jours');
    expect(grave(e, 'feu').poser?.nom).toBe('Poser un foyer');
    const h = e.maisons[0]!;
    const pose = ok(M.poserMeuble(e, { type: 'foyer', point: { x: h.x + 2.5, y: h.y + 2 }, angle: 0 })).etat;
    expect(court(reserve(pose, { bois: 5 }), 'feu')).toMatch(/^Feu pas fini \/ 0 \/ \d+ pierre$/);
    expect(court(reserve(aJour(pret(pose), DEBUT_HIVER + 1), { bois: 3 }), 'bois')).toBe('Peu de bois / 3 / 20 bûches');
  });
});

describe('le feu à garnir : la vraie cause', () => {
  /** Une maison, son foyer fait, et tant de bûches dedans. */
  const chaud = (dedans: number, plus: object): EtatJeu => {
    const e = aJour(maison(), DEBUT_HIVER + 1);
    const h = e.maisons[0]!;
    const pose = ok(M.poserMeuble(e, { type: 'foyer', point: { x: h.x + 2.5, y: h.y + 2 }, angle: 0 })).etat;
    const r = S.avancer(reserve(pret(pose), plus), 1 / 60);
    return avecSim(r, { stocks: r.simulation!.stocks.map((s) => (s.genre === 'foyer' ? { ...s, contenu: dedans ? { bois: dedans } : {} } : s)), personnes: r.simulation!.personnes.map((p) => ({ ...p, porte: {}, activite: { genre: 'oisif', etape: 'faire' } })) } as never);
  };
  it('plus une bûche : il s’éteint, puis il est éteint', () => {
    expect(court(chaud(2, { pain: 20 }), 'travail:b:')).toBe('Le feu s’éteint / Plus de bois');
    expect(court(chaud(0, { pain: 20 }), 'travail:b:')).toBe('Le feu est éteint / Plus de bois');
    expect(grave(chaud(2, { pain: 20 }), 'travail:b:').phrase).toBe('Plus de bois pour le feu : fais abattre un arbre.');
  });
  it('du bois que nul ne peut atteindre ; nul chemin jusqu’au feu', () => {
    const e = chaud(2, { pain: 20, bois: 12 });
    expect(S.alertes(e).filter((a) => a.id.startsWith('travail:b:'))).toEqual([]);
    const barre = (cles: string[]): EtatJeu => avecSim(e, { inaccessibles: Object.fromEntries(cles.map((c) => [c, e.simulation!.pas + 600])) });
    const loin = barre([e.simulation!.stocks.find((s) => s.contenu.bois === 12)!.id]);
    expect(court(loin, 'travail:b:')).toBe('Le feu s’éteint / Bois hors d’atteinte');
    expect(grave(loin, 'travail:b:').phrase).toMatch(/^Le bois qui reste pour le feu est hors d’atteinte : /);
    const feu = e.simulation!.stocks.find((s) => s.genre === 'foyer')!.id;
    expect(court(barre([`b:${feu}`]), 'travail:b:')).toBe('Le feu s’éteint / Aucun chemin');
  });
});

describe('les gens', () => {
  const e = (): EtatJeu => avec().e;
  it('à bout, affaibli : « il », « elle », « Toi », et la cause', () => {
    expect(court(lui(e(), { sante: 0 }), 'sante')).toBe('Toi / À bout de forces');
    expect(court(lui(e(), { besoins: { froid: 1 } as never }), 'sante')).toBe('Toi / Faible, tu as froid');
    expect(court(avecOuvrier(e(), 'Colin', { sante: 0, besoins: { froid: 1 } as never }), 'sante:ouvrier')).toBe('Colin / À bout, il a froid');
    expect(court(avecOuvrier(e(), 'Colin', { besoins: { sommeil: 1 } as never }), 'sante:ouvrier')).toBe('Colin / Faible, il a sommeil');
    expect(court(avecOuvrier(e(), 'Colin', { vie: { ne: -20, sexe: 'femme' } as never, besoins: { faim: 1 } as never }), 'sante:ouvrier')).toBe('Colin / Faible, elle a faim');
  });
  it('la soif : boire, ou creuser s’il n’y a pas d’eau', () => {
    const soif = ok(S.activerSoif(e())).etat;
    const s = grave(lui(soif, { besoins: { soif: 1 } as never }), 'soif:');
    expect([s.court, s.remede?.nom]).toEqual([{ titre: 'Toi', etat: 'Tu as très soif' }, 'Boire']);
    expect(court(avecOuvrier(soif, 'Colin', { besoins: { soif: 1 } as never }), 'soif:ouvrier')).toBe('Colin / Il a très soif');
    // Le pays 31 n'a pas d'eau.
    const sec = ok(S.activerSoif(avec(31).e)).etat;
    const x = grave(lui(avecSim(sec, { soif: { ...sec.simulation!.soif!, cruches: {}, outres: {} } } as never), { besoins: { soif: 1 } as never }), 'soif:');
    expect([x.court, x.remede?.nom]).toEqual([{ titre: 'Toi', etat: 'Soif, pas d’eau' }, 'Creuser un puits de fortune']);
  });
  it('loin de tout, avec « Rentrer » ; enfermé', () => {
    const p = e().simulation!.personnes[0]!;
    const a = grave(lui(e(), { x: p.x + 400, y: p.y, porte: {}, chemin: [], activite: { genre: 'oisif', etape: 'faire' }, ordres: [], besoins: { faim: 1 } as never }), 'loin:');
    expect([a.court, a.remede?.nom]).toEqual([{ titre: 'Toi', etat: 'Faim, loin de tout' }, 'Rentrer']);
    const clos = maison(false);
    const h = clos.maisons[0]!;
    expect(court(lui(clos, { x: h.x + 2.5, y: h.y + 2 }), 'enferme:')).toBe('Toi / Enfermé, sans porte');
  });
  it('celui qui va partir : chaque plainte a son mot', () => {
    const q = aJour(e(), 10);
    const plaint = (raison: string, sexe = 'homme'): string => court(avecOuvrier(q, 'Guillaume', { vie: { ne: -20, sexe } as never, contrat: { salaire: 4, payeJusqua: 0, plainte: { raison, depuis: q.simulation!.pas - 1440 * 60 } } as never }), 'plainte:');
    expect(plaint('impaye')).toBe('Guillaume / Part demain : paie-le');
    expect(['impaye', 'faim', 'froid', 'sans_toit', 'epuise'].map((x) => plaint(x, 'femme').split(' : ')[1])).toEqual(['paie-la', 'elle a faim', 'elle a froid', 'sans lit', 'épuisée']);
  });
  it('une famille qui part', () => {
    const v = unVillage();
    const f = familles(v)[0]!;
    const part = (j: number): string => court(regler(v, { part: { pas: v.simulation!.pas + j * 1440, cause: 'faim' } } as never), `famille_part:${f.id}`);
    expect([part(2), part(1)]).toEqual([`Les ${f.nom} / Partent dans 2 jours`, `Les ${f.nom} / Partent demain`]);
  });
});

it('un champ mûr avant le gel', () => {
  const { e, d } = avec();
  const seme = ok(S.creerChamp(e, rect(d.x + 5, d.y + 5, 5, 5), 'legumes')).etat;
  const mur = (jour: number): EtatJeu => { const q = aJour(seme, jour); return avecSim(q, { parcelles: q.simulation!.parcelles.map((p) => ({ ...p, phase: 'mure', depuis: q.simulation!.pas })) } as never); };
  const jour = Array.from({ length: 60 }, (_, i) => i).find((j) => S.alertes(mur(j)).some((a) => a.id.startsWith('gel:') && a.niveau === 'grave'))!;
  expect(court(mur(jour), 'gel:')).toMatch(/^Moissonne vite \/ Gel dans [1-3] jours?$/);
});

it('une dette à rendre', () => {
  const e = avecSim(auRang(domaine().e, 3, 12), { pieces: 10 });
  const dette = (jours: number): string => court(avecSim(e, { prets: { ...e.simulation!.prets!, liste: [{ id: 'p', preteur: 'marchand', capital: 120, prete: 120, courus: 0, maj: e.simulation!.pas, fin: e.simulation!.pas + jours * 1440, gages: [], delais: 0 }] } } as never), 'pret:');
  expect([dette(1), dette(0)]).toEqual(['Dette : 120 pièces / À rendre demain', 'Dette : 120 pièces / À rendre avant 18 h']);
});
