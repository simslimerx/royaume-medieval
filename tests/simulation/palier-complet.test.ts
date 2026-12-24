import { describe, expect, it } from 'vitest';

import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { lireSimulation } from '../../src/simulation/sauvegarde';
import { tracerPiece } from '../modele/outils';
import { avec, bonJoueur, brancher, jouer, jours, nouvelle, ok, phrases, pret, rect } from './joueur';
import { verifierComptes } from './verifier';

brancher();

const relu = (e: EtatJeu) => lireSimulation(JSON.parse(JSON.stringify(e.simulation)))!;
const poste = (e: EtatJeu, cle: string): number => e.simulation!.batis![0]?.postes[cle] ?? 0;
function maisonFinie(): { e: EtatJeu; x: number; y: number; h: EtatJeu['maisons'][number] } {
  const { e: e0, d } = avec();
  const [x, y] = [d.x + 12, d.y + 12];
  let e = ok(tracerPiece(e0, { x, y }, { x: x + 5, y: y + 4 })).etat;
  e = pret(ok(M.poserOuvertureAuPoint(e, 'porte', { x: x + 2.5, y: y + 4 }, 1)).etat);
  return { e, x, y, h: e.maisons[0]! };
}
const recolte = (graine: number, avant: number): EtatJeu => jours(ok(S.commencerRecolte(M.nouvellePartieCarte({ taille: 'petite', graine }))).etat, avant);

describe('retoucher une maison bâtie', () => {
  it('faire glisser une porte ou déplacer la maison ne coûte rien', () => {
    const { e, x, y, h } = maisonFinie();
    const glissee = S.avancer(ok(M.deplacerOuverture(e, h.id, h.ouvertures[0]!.id, { x: x + 1.2, y: y + 4 })).etat, 9);
    const partie = S.avancer(ok(M.deplacerMaison(e, h.id, { x: 1, y: 1 })).etat, 9);
    for (const r of [glissee, partie]) {
      expect(S.chantiers(r)).toEqual([]);
      expect(r.simulation!.bilan.rendu).toEqual({});
    }
  });

  it('une cloison et une fenêtre ne demandent qu’elles-mêmes ; on y habite pendant les travaux', () => {
    const { e, x, y, h } = maisonFinie();
    const cloison = S.avancer(ok(M.poserMur(e, { x: x + 2.5, y }, { x: x + 2.5, y: y + 4 })).etat, 1);
    expect(S.chantierDe(cloison, h.id)).toMatchObject({ etape: 'murs_bas', transforme: true });
    expect(S.etapeMaison(cloison, h.id)).toMatchObject({ finie: false, transforme: true });
    const avecFenetre = ok(M.poserOuvertureAuPoint(e, 'fenetre', { x: x + 2.5, y }, 1)).etat;
    expect(S.chantierDe(S.avancer(avecFenetre, 1), h.id)!.etape).toBe('fenetres');
    // Même en repartant une seconde fois du même état.
    expect(S.chantierDe(S.avancer(avecFenetre, 1), h.id)).not.toBeNull();
  });

  it('un autre matériau : l’ancien mur tient jusqu’à ce que le nouveau soit monté', () => {
    const { e, h } = maisonFinie();
    const r = jours(ok(M.changerMateriauMur(e, h.id, 'torchis', h.murs![0]!.id)).etat, 2);
    expect(S.chantierDe(r, h.id)).not.toBeNull();
    expect(poste(r, 'murs/mur/bois')).toBeCloseTo(poste(e, 'murs/mur/bois'), 6);
    expect(r.simulation!.bilan.rendu).toEqual({});
  });

  it('rouverte puis refermée plus grande, elle garde ce qui est bâti', () => {
    const { e, x, y, h } = maisonFinie();
    let r = S.avancer(ok(M.supprimerMur(e, h.id, h.murs![0]!.id)).etat, 30);
    expect(r.maisons).toHaveLength(0);
    expect(r.simulation!.bilan.rendu).toEqual({});
    for (const [a, b] of [[{ x, y }, { x, y: y - 2 }], [{ x, y: y - 2 }, { x: x + 5, y: y - 2 }], [{ x: x + 5, y: y - 2 }, { x: x + 5, y }]] as const) r = ok(M.poserMur(r, a, b)).etat;
    r = S.avancer(r, 1);
    expect(r.maisons).toHaveLength(1);
    expect(poste(r, 'murs/mur/bois')).toBeCloseTo(18, 1);
    expect(S.chantiers(r)).toHaveLength(1);
    expect(S.estCouverte(r, r.maisons[0]!)).toBe(true);
  });

  it('un sol changé dans une maison finie est gratuit et immédiat, comme dehors', () => {
    const { e, h } = maisonFinie();
    const r = S.avancer(ok(M.changerSol(e, h.id, h.pieces[0]!.id, 'gravier')).etat, 1);
    expect(S.chantiers(r)).toEqual([]);
    expect(poste(r, 'sols/sol/gravier')).toBeCloseTo(20, 1);
  });

  it('on a six heures pour changer d’avis, même quand le temps passe ; un grand pas vaut tous ses petits', () => {
    const { e, h } = maisonFinie();
    const sans = ok(M.supprimerMaison(e, h.id)).etat;
    const apres = S.avancer(sans, 4);
    const remise = S.avancer({ ...apres, maisons: e.maisons }, 9);
    expect(S.chantiers(remise)).toEqual([]);
    expect(remise.simulation!.bilan.rendu).toEqual({});
    expect(relu(apres).batis).toEqual(apres.simulation!.batis);
    const grand = S.avancer(sans, 9);
    let petits = sans;
    for (let i = 0; i < 36; i++) petits = S.avancer(petits, 0.25);
    expect(petits.simulation).toEqual(grand.simulation);
    expect(grand.simulation!.batis).toEqual([]);
    expect(grand.simulation!.bilan.rendu.bois).toBeGreaterThan(20);
    verifierComptes(grand);
  });
});

it('murs libres et clôtures restent immédiats : ni chantier, ni coût, ni matériaux rendus', () => {
  const { e: e0, d } = avec();
  let e = ok(M.poserMur(e0, { x: d.x + 14, y: d.y + 14 }, { x: d.x + 19, y: d.y + 14 })).etat;
  e = ok(M.creerTraceObjet(e, { type: 'cloture_piquets', points: [{ x: d.x + 14, y: d.y + 30 }, { x: d.x + 22, y: d.y + 30 }] })).etat;
  e = S.avancer(e, 1);
  expect(S.chantiers(e)).toEqual([]);
  expect(S.estFait(e, e.traces[0]!.id)).toBe(true);
  const sans = S.avancer({ ...e, traces: [] }, 9);
  expect(sans.simulation!.bilan.rendu).toEqual({});
  verifierComptes(sans);
});

describe('passer du palier « récolter » au jeu entier', { timeout: 60000 }, () => {
  it('garde tout, rien n’est à rebâtir, et ce qui fut gratuit ne rend rien', () => {
    let e = recolte(1, 2);
    const d = M.carteDe(e)!.depart;
    e = ok(tracerPiece(e, { x: d.x + 12, y: d.y + 12 }, { x: d.x + 17, y: d.y + 16 })).etat;
    e = ok(M.poserExterieur(e, { type: 'bucher', point: { x: d.x + 25, y: d.y + 8 } })).etat;
    e = ok(S.creerChamp(e, rect(d.x + 13, d.y + 24, 6, 6), 'legumes')).etat;
    e = S.avancer(e, 5);
    const r = ok(S.commencer(e)).etat;
    expect(S.besoinsActifs(r)).toBe(true);
    expect(S.chantiers(r)).toEqual([]);
    expect(S.inventaire(r)).toEqual(S.inventaire(e));
    expect(S.champs(r)[0]).toMatchObject({ culture: 'legumes' });
    expect(r.simulation!.personnes[0]).toMatchObject({ sante: 1, besoins: { faim: 0, froid: 0, sommeil: 0, repos: 0 } });
    expect(ok(S.commencer(r)).etat).toBe(r);
    expect(relu(r)).toEqual(r.simulation);
    const sans = S.avancer(ok(M.supprimerMaison(r, r.maisons[0]!.id)).etat, 9);
    expect(sans.simulation!.batis).toEqual([]);
    expect(sans.simulation!.bilan.rendu).toEqual({});
    verifierComptes(sans);
  });

  it.each([3, 30, 44])('entré le jour %i, même sans abri ni vivres, on ne s’affaiblit pas avant d’avoir pu s’installer', (jour) => {
    const e = ok(S.commencer(recolte(4, jour))).etat;
    const repit = (e.simulation!.grace! - e.simulation!.pas) / 1440;
    expect(repit).toBeGreaterThanOrEqual(10);
    expect(phrases(e).some((p) => /^Tu as encore \d+ jours pour t’installer/.test(p))).toBe(true);
    expect(jouer(e, Math.floor(repit), (x) => x).santeMin).toBe(1);
  });

  it('un pays neuf n’a pas de répit ; le messager vient au premier matin après le passage', () => {
    expect(nouvelle(1).simulation!.grace).toBeUndefined();
    expect(S.lettres(jours(ok(S.commencer(recolte(2, 20))).etat, 2)).map((l) => l.titre)).toEqual(['Bon de terrain']);
  });
});

it('le seigneur écrit une fois pour la première moisson, une fois pour la première maison', { timeout: 60000 }, () => {
  // Une maison bâtie pour de bon, et du blé fauché.
  const { e } = maisonFinie();
  const etat = jours({ ...e, simulation: { ...e.simulation!, bilan: { ...e.simulation!.bilan, recolte: { paille: 5 } } } }, 12);
  const l = S.lettres(etat);
  expect(l.map((x) => x.titre).sort()).toEqual(['Bon de terrain', 'Ta première maison', 'Ta première moisson']);
  expect(l.at(-1)!.titre).toBe('Bon de terrain');
  expect(l.filter((x) => x.surface).map((x) => x.surface).sort()).toEqual([100, 100, 400]);
  expect(etat.simulation!.terrainOffert).toBe(600);
  expect(relu(etat).lettres).toEqual(etat.simulation!.lettres);
});

/** Il pose tout comme il faut, mais laisse chaque chose à la même priorité ; `tous` : il ne revient que tous les tant de jours. */
const debutant = (tous: number): ReturnType<typeof bonJoueur> => {
  const bon = bonJoueur();
  let jour = 0;
  return (e0, x) => {
    if (jour++ % tous) return e0;
    let e = bon(e0, x);
    const { taches, parcelles, chantiers } = e.simulation!;
    for (const t of [...taches, ...parcelles, ...chantiers]) if (t.priorite !== 2) e = ok(S.prioriser(e, t.id, 2)).etat;
    return e;
  };
};
it.each([9, 17, 29])('sans régler aucune priorité, et même en ne regardant que tous les quatre jours, un débutant passe la première année (pays %i)', { timeout: 60000 }, (graine) => {
  for (const tous of [1, 4]) expect(jouer(nouvelle(graine), 60, debutant(tous)).santeMin).toBeGreaterThan(0.5);
});

describe('ce que l’on voit des gens au travail', () => {
  const avecJoueur = (e: EtatJeu, plus: object): EtatJeu => ({ ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((p) => ({ ...p, ...plus })) } });
  const besoins = { faim: 0, sommeil: 0, froid: 0, repos: 0 };
  it('un signe au-dessus de lui : le besoin le plus pressant, seulement s’il presse', () => {
    const { e } = avec();
    expect(S.gens(e)[0]!.signe).toBeUndefined();
    expect(S.gens(avecJoueur(e, { besoins: { ...besoins, faim: 0.6, froid: 0.8 } }))[0]!.signe).toEqual({ besoin: 'froid', grave: false });
    expect(S.gens(avecJoueur(e, { besoins: { ...besoins, faim: 1 } }))[0]!.signe).toEqual({ besoin: 'faim', grave: true });
    expect(S.gens(avecJoueur(recolte(1, 0), { besoins: { ...besoins, faim: 1 } }))[0]!.signe).toBeUndefined();
  });

  it('un feu flambe quand il fait froid et que quelqu’un est là', () => {
    const { e: e0, x, y } = maisonFinie();
    let e = pret(ok(M.poserMeuble(e0, { type: 'foyer', point: { x: x + 3.5, y: y + 0.9 }, angle: 0 })).etat);
    expect(S.feux(e)).toMatchObject([{ etat: 'vide', plein: 0 }]);
    e = { ...e, simulation: { ...e.simulation!, stocks: e.simulation!.stocks.map((s) => (s.genre === 'foyer' ? { ...s, contenu: { bois: 4 } } : s)) } };
    expect(S.feux(e)).toMatchObject([{ etat: 'garni', plein: 0.5 }]);
    const hiver = avecJoueur(ok(M.reglerJour(e, 42)).etat, { x: x + 2, y: y + 2, chemin: [] });
    expect(S.feux(hiver)).toMatchObject([{ etat: 'allume' }]);
    expect(S.feux(avecJoueur(hiver, { x: x + 2, y: y + 9 }))).toMatchObject([{ etat: 'garni' }]);
  });

  it('un geste par étape de chantier', () => {
    const { e, h } = maisonFinie();
    const pose = (etape: S.IdEtape, fait: number): string => {
      const chantier = { id: h.id, genre: 'maison' as const, etape, fait, total: 10, apporte: { bois: 99, paille: 99, pierre: 99, planches: 99 }, priorite: 2 as const, x: h.x, y: h.y, soin: 0, heures: 0 };
      const avant = S.ETAPES_CHANTIER.slice(0, S.ETAPES_CHANTIER.findIndex((x) => x.id === etape)).map((x) => `${x.id}/`);
      const b = e.simulation!.batis![0]!;
      const bati = { ...b, postes: Object.fromEntries(Object.entries(b.postes).filter(([k]) => avant.some((x) => k.startsWith(x)))) };
      return S.gens(avecJoueur({ ...e, simulation: { ...e.simulation!, chantiers: [chantier], batis: [bati] } }, { activite: { genre: 'travailler', etape: 'faire', cle: `c:${h.id}` } }))[0]!.dessin.pose!;
    };
    expect([pose('piquets', 1), pose('fondations', 1), pose('charpente', 1), pose('charpente', 9), pose('toit', 1), pose('portes', 1), pose('sols', 0.01)]).toEqual(['marteler', 'becher', 'scier', 'marteler', 'marteler', 'scier', 'becher']);
  });
});

it('le jeu sait dire quels modèles sont à la portée d’un débutant', () => {
  const { e } = avec();
  for (const o of [{ genre: 'fenetre', type: 'volet_bois' }, { genre: 'porte', type: 'porte_planches' }, { genre: 'mur', type: 'bois' }, { genre: 'toit', type: 'chaume' }, { genre: 'meuble', type: 'foyer' }, { genre: 'exterieur', type: 'epouvantail' }] as const) expect(S.faisable(e, o)).toEqual({ possible: true });
  expect(S.faisable(e, { genre: 'fenetre', type: 'fenetre_croisillons' })).toEqual({ possible: false, raison: 'Il faut un menuisier pour cet ouvrage : seul, choisis un modèle plus simple.' });
  expect(S.faisable(e, { genre: 'toit', type: 'bardeaux' }).raison).toBe('Il manque les planches, et personne ne sait encore en faire ici : choisis un modèle plus simple.');
  expect(S.faisable(recolte(1, 0), { genre: 'fenetre', type: 'fenetre_croisillons' })).toEqual({ possible: true });
});

describe('les champs', { timeout: 60000 }, () => {
  it('pendant le tracé, chaque case refusée dit pourquoi, et `creerChamp` suit la même règle', () => {
    const { e: e0, d } = avec();
    let e = ok(tracerPiece(e0, { x: d.x + 12, y: d.y + 12 }, { x: d.x + 16, y: d.y + 16 })).etat;
    e = ok(S.creerChamp(e, rect(d.x + 20, d.y + 20, 4, 4), 'ble')).etat;
    const cases = rect(d.x + 14, d.y + 14, 8, 8);
    const t = S.trierChamp(e, cases, 'legumes');
    expect(t.bonnes.length + t.refusees.length).toBe(64);
    expect(new Set(t.refusees.map((c) => c.raison))).toEqual(new Set(['C’est trop près d’un mur.', 'Un autre champ est déjà là.']));
    expect(t).toMatchObject({ valide: true, raison: 'C’est trop près d’un mur.' });
    expect(S.champs(ok(S.creerChamp(e, cases, 'legumes')).etat)[1]!.cases).toHaveLength(t.bonnes.length);
    expect(S.trierChamp(e, rect(d.x - 60, d.y, 3, 3)).raison).toBe('Cette terre n’est pas à toi.');
    expect(S.trierChamp(e, rect(d.x + 26, d.y + 30, 1, 2))).toMatchObject({ valide: false, raison: 'Un champ demande au moins 4 mètres carrés.' });
  });

  it('un chemin peint prend sa place ; une clôture, non', () => {
    const { e: e0, d } = avec();
    const e = ok(S.creerChamp(e0, rect(d.x + 10, d.y + 20, 8, 8), 'ble')).etat;
    const cloture = S.avancer(ok(M.creerTraceObjet(e, { type: 'cloture_piquets', points: [{ x: d.x + 8, y: d.y + 24 }, { x: d.x + 20, y: d.y + 24 }] })).etat, 0.1);
    expect(S.champs(cloture)[0]!.cases).toHaveLength(64);
    const chemin = S.avancer(ok(M.peindreSol(e, M.casesPinceauSol(e, [{ x: d.x + 10, y: d.y + 21 }, { x: d.x + 18, y: d.y + 21 }], 2), 'gravier')).etat, 0.1);
    expect(S.champs(chemin)[0]!.cases).toHaveLength(48);
  });

  it('le gel tue ce qui n’est pas moissonné, blé compris ; le jeu prévient, et la friche dit d’où elle vient', () => {
    const { e: e0, d } = avec();
    const tard = jours(e0, 27);
    let e = ok(S.creerChamp(tard, rect(d.x + 13, d.y + 24, 5, 5), 'legumes')).etat;
    const id = S.champs(e)[0]!.id;
    e = pret(e);
    expect(S.champs(e)[0]!.friche).toEqual({ de: 'neuf', age: 0 });
    // Un champ de blé vert, semé trop tard.
    const seme: EtatJeu = { ...e, simulation: { ...e.simulation!, parcelles: e.simulation!.parcelles.map((p) => ({ ...p, culture: 'ble' as const, phase: 'pousse' as const, depuis: e.simulation!.pas, croissance: 0.1 })) } };
    expect(phrases(seme)).toContain('Ton blé ne sera pas mûr avant le gel : il sera perdu.');
    expect(S.champs(seme)[0]).toMatchObject({ perdu: true });
    const hiver = jours(seme, 17);
    expect(S.champs(hiver)[0]).toMatchObject({ phase: 'friche', friche: { de: 'gel' } });
    expect(S.champs(hiver)[0]!.friche!.age).toBeGreaterThan(0);
    expect(relu(hiver).parcelles).toEqual(hiver.simulation!.parcelles);
    // Mûr mais encore debout : on presse le joueur.
    const mur: EtatJeu = { ...jours(e, 7), };
    const debout: EtatJeu = { ...mur, simulation: { ...mur.simulation!, parcelles: mur.simulation!.parcelles.map((p) => ({ ...p, culture: 'ble' as const, phase: 'mure' as const, depuis: mur.simulation!.pas, croissance: 1 })) } };
    expect(phrases(debout).some((p) => /^Moissonne ton blé avant le gel : il arrive dans \d+ jours?\.$/.test(p))).toBe(true);
    expect(id).toBeTruthy();
  });

  it('trop tard, il garde ses graines ; on peut le lui demander quand même', () => {
    const { e: e0, d } = avec();
    const e = ok(S.creerChamp(jours(e0, 25.5), rect(d.x + 13, d.y + 24, 4, 4), 'ble')).etat;
    const parcelleId = S.champs(e)[0]!.id;
    const non = S.ordonner(e, S.ID_JOUEUR, { genre: 'champ', parcelleId });
    expect(non).toMatchObject({ ok: false, raison: 'Trop tard pour semer du blé : il ne sera pas mûr avant le gel.' });
    const oui = ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'champ', parcelleId, risque: true })).etat;
    expect(relu(oui).parcelles).toEqual(oui.simulation!.parcelles);
    expect(S.ouvrageDuJoueur(oui)?.genre).toBe('becher');
  });
});

describe('les oiseaux et l’épouvantail', () => {
  function champMur(epouvantail: boolean): EtatJeu {
    const { e: e0, d } = avec();
    const e = pret(ok(S.creerChamp(e0, rect(d.x + 10, d.y + 18, 20, 20), 'ble')).etat);
    const p0 = e.simulation!.parcelles[0]!;
    const objet = { id: 'objet-epouvantail', type: 'epouvantail', x: p0.x, y: p0.y, angle: 0, graine: 1 } as EtatJeu['exterieurs'][number];
    // Personne pour moissonner : on ne regarde que les oiseaux.
    return {
      ...e, exterieurs: epouvantail ? [...e.exterieurs, objet] : e.exterieurs,
      simulation: {
        ...e.simulation!, importances: { recolter: 0 }, parcelles: [{ ...p0, phase: 'mure', croissance: 1 }],
        faits: [...e.simulation!.faits!, ...(epouvantail ? [{ id: objet.id, genre: 'exterieur' as const, type: 'epouvantail', x: p0.x, y: p0.y, qualite: 1 }] : [])],
      },
    };
  }
  it('sans épouvantail, un champ mûr perd un peu chaque jour ; un seul en garde 400 m²', () => {
    const [nu, garde] = [champMur(false), champMur(true)];
    expect(S.pillages(nu)).toMatchObject([{ quoi: 'mure', part: 1, present: true }]);
    expect(phrases(nu)).toContain('Les oiseaux mangent ton blé mûr : moissonne vite, ou pose un épouvantail.');
    expect(S.pillages(garde)).toEqual([]);
    const soin = (e: EtatJeu): number => jours(e, 5).simulation!.parcelles[0]!.soin;
    expect(soin(nu)).toBeCloseTo(0.95, 2);
    expect(soin(garde)).toBeGreaterThan(0.99);
    // Le champ garde ses quatre cents cases sous l'épouvantail.
    expect(S.champs(jours(garde, 1))[0]!.cases).toHaveLength(400);
    const c = nu.simulation!.parcelles[0]!;
    expect(S.casesProtegees(nu, c)).toHaveLength(400);
  });

  it('le semis frais aussi, et la nuit les oiseaux dorment', () => {
    const e = champMur(false);
    const seme: EtatJeu = { ...e, simulation: { ...e.simulation!, parcelles: e.simulation!.parcelles.map((p) => ({ ...p, phase: 'pousse' as const, croissance: 0, depuis: e.simulation!.pas })) } };
    expect(phrases(seme)).toContain('Les oiseaux mangent ton semis : pose un épouvantail.');
    const soin = jours(seme, 5).simulation!.parcelles[0]!.soin;
    expect(soin).toBeCloseTo(0.94, 2);
    expect(S.champs(jours(seme, 5))[0]!.pille).toBeGreaterThan(0.9);
    expect(S.champs(jours(champMur(true), 1))[0]!.pille).toBeUndefined();
    expect(S.pillages({ ...seme, horloge: { ...seme.horloge, heure: 23 } })[0]!.present).toBe(false);
    expect(S.pillages(jours(seme, 5))).toEqual([]);
  });
});
