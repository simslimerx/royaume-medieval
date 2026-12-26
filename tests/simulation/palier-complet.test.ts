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
  it('faire glisser une porte ne coûte rien', () => {
    const { e, x, y, h } = maisonFinie();
    const glissee = S.avancer(ok(M.deplacerOuverture(e, h.id, h.ouvertures[0]!.id, { x: x + 1.2, y: y + 4 })).etat, 9);
    expect(S.chantiers(glissee)).toEqual([]);
    expect(glissee.simulation!.bilan.rendu).toEqual({});
  });

  it('une maison bâtie ne se déplace plus : ailleurs, elle est à rebâtir ; remise à temps, rien n’est perdu', () => {
    const { e, h } = maisonFinie();
    expect(S.peutDeplacerMaison(e, h.id)).toEqual({ possible: false, raison: 'Une maison bâtie ne se déplace plus : démolis-la, puis rebâtis-la ailleurs.' });
    const ailleurs = S.avancer(ok(M.deplacerMaison(e, h.id, { x: 1, y: 1 })).etat, 1);
    expect(S.chantierDe(ailleurs, h.id)!.avancement).toBeLessThan(0.05);
    expect(S.estCouverte(ailleurs, ailleurs.maisons[0]!)).toBe(false);
    expect(ailleurs.simulation!.bilan.rendu).toEqual({});
    expect(relu(ailleurs).batis).toEqual(ailleurs.simulation!.batis);
    const remise = S.avancer({ ...ailleurs, maisons: e.maisons }, 1);
    expect(S.estCouverte(remise, remise.maisons[0]!)).toBe(true);
    expect(S.chantiers(remise)).toEqual([]);
    const rendue = S.avancer(ailleurs, 9);
    expect(rendue.simulation!.bilan.rendu.bois).toBeGreaterThan(20);
    verifierComptes(rendue);
    // Des piquets, eux, se replantent.
    const { e: e0, d } = avec();
    const projet = S.avancer(ok(tracerPiece(e0, { x: d.x + 12, y: d.y + 12 }, { x: d.x + 15, y: d.y + 15 })).etat, 0.1);
    expect(S.peutDeplacerMaison(projet, projet.maisons[0]!.id)).toEqual({ possible: true });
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
  // Un pays d'avant la caravane : une maison bâtie pour de bon, et du blé fauché.
  const { e } = maisonFinie();
  const etat = jours({ ...e, simulation: { ...e.simulation!, moissonne: true } }, 12);
  const l = S.lettres(etat);
  expect(l.map((x) => x.titre).sort()).toEqual(['Bon de terrain', 'Ta première maison', 'Ta première moisson']);
  expect(l.at(-1)!.titre).toBe('Bon de terrain');
  expect(l.filter((x) => x.surface).map((x) => x.surface).sort()).toEqual([100, 100, 400]);
  expect(etat.simulation!.terrainOffert).toBe(600);
  expect(relu(etat).lettres).toEqual(etat.simulation!.lettres);
});

/** Il pose tout comme il faut, mais laisse chaque chose à la même priorité ; `tous` : il ne revient que tous les tant de jours. */
const debutant = (tous: number): ReturnType<typeof bonJoueur> => {
  const bon = bonJoueur(tous);
  let jour = 0;
  return (e0, x) => {
    if (jour++ % tous) return e0;
    let e = bon(e0, x);
    const { taches, parcelles, chantiers } = e.simulation!;
    for (const t of [...taches, ...parcelles, ...chantiers]) if (t.priorite !== 2) e = ok(S.prioriser(e, t.id, 2)).etat;
    return e;
  };
};
it.each([4, 7, 8])('sans régler aucune priorité, et même en ne regardant que tous les quatre jours, un débutant passe la première année (pays %i)', { timeout: 180_000 }, (graine) => {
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
  expect(S.faisable(e, { genre: 'fenetre', type: 'fenetre_croisillons' })).toEqual({ possible: false, raison: 'Il faut un menuisier pour cet ouvrage : seul, choisis plutôt des volets de bois.', alternative: { genre: 'fenetre', type: 'volet_bois', nom: 'des volets de bois' } });
  // Les planches, il les scie lui-même ; le tissu, personne ne sait en faire.
  for (const o of [{ genre: 'toit', type: 'bardeaux' }, { genre: 'sol', type: 'bois' }, { genre: 'meuble', type: 'tabouret' }] as const) expect(S.faisable(e, o)).toEqual({ possible: true });
  expect(S.faisable(e, { genre: 'meuble', type: 'lit_planches' })).toMatchObject({ possible: false, raison: 'Il manque le tissu, et personne ne sait encore en faire ici : choisis plutôt « Paillasse ».', alternative: { genre: 'meuble', type: 'paillasse' } });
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

describe('ce que le jeu conseille se peut faire', { timeout: 60000 }, () => {
  it('racines, graines, paille, osier, argile : un endroit à toucher, une action qui le donne, puis il s’épuise', () => {
    const { e } = avec();
    for (const [ressource, id] of [['legumes', 'racines'], ['graines_plants', 'graines'], ['paille', 'faucher'], ['osier', 'osier'], ['argile', 'argile'], ['bois', 'ramasser'], ['pierre', 'ramasser']] as const) {
      const ou = S.trouverOu(e, ressource)!;
      expect(ou, ressource).not.toBeNull();
      const a = S.actionsSur(e, ou.cible).find((x) => x.id === id)!;
      expect(a.donne[0]![0]).toBe(ressource);
      expect(a, ressource).toMatchObject({ id, possible: true });
      expect(S.ordonner(e, S.ID_JOUEUR, a.demande).ok).toBe(true);
    }
    const ou = S.trouverOu(e, 'paille')! as { cible: { sauvageId: string }; x: number; y: number };
    const faucher = S.actionsSur(e, ou.cible).find((a) => a.id === 'faucher')!;
    const apres = jours(ok(S.ordonner(e, S.ID_JOUEUR, faucher.demande)).etat, 1.5);
    expect(S.quantiteDe(apres, 'paille') - S.quantiteDe(e, 'paille')).toBeGreaterThan(9);
    expect(S.actionsSur(apres, ou.cible).find((a) => a.id === 'faucher')).toMatchObject({ possible: false });
    expect(S.fauchee(apres, M.sauvageDe(apres, ou.cible.sauvageId)!)).toBe(1);
    // L'endroit montré change : jamais une touffe déjà rasée.
    expect(S.trouverOu(apres, 'paille')!.cible).not.toEqual(ou.cible);
  });

  it('en hiver, plus rien à cueillir : l’alerte n’envoie personne ramasser', () => {
    const { e } = avec();
    const hiver = ok(M.reglerJour({ ...e, simulation: { ...e.simulation!, stocks: [] } }, 42)).etat;
    expect(S.trouverOu(hiver, 'legumes')).toBeNull();
    expect(phrases(hiver)).toContain('Il n’y a plus rien à manger : plus rien ne pousse avant le printemps, repose-toi près du feu.');
  });
});

describe('un chantier dit juste ce qui lui manque', () => {
  it('le devis déduit ce qui est livré et bâti ; le total compte tous les chantiers', () => {
    const { e: e0, d } = avec();
    const c = S.maisonConseillee(e0);
    const [x, y] = [d.x + 14, d.y + 14];
    let e = ok(tracerPiece(e0, { x, y }, { x: x + c.l, y: y + c.h }, { mur: c.mur, toit: c.toit, sol: c.sol })).etat;
    e = S.avancer(ok(M.poserOuvertureAuPoint(e, 'porte', { x: x + 1.5, y: y + c.h }, 1, undefined, c.porte)).etat, 0.1);
    const id = e.maisons[0]!.id;
    const ligne = (etat: EtatJeu, r: string) => S.devisChantier(etat, id)!.materiaux.find((m) => m.ressource === r)!;
    for (const m of c.materiaux) expect(ligne(e, m.ressource).voulu, m.ressource).toBeCloseTo(m.voulu, 6);
    expect(ligne(e, 'paille')).toMatchObject({ voulu: 54, reste: 54, enReserve: 32, manque: 22 });
    expect(S.manqueEnTout(e).find((m) => m.ressource === 'paille')!.manque).toBeCloseTo(22, 6);
    const plus = jours(e, 4);
    expect(ligne(plus, 'pierre').reste).toBeLessThan(1);
    expect(ligne(plus, 'pierre').voulu).toBeCloseTo(ligne(e, 'pierre').voulu, 6);
    expect(S.devisChantier(plus, id)!.heures).toBeLessThan(S.devisChantier(e, id)!.heures);
  });

  it('l’alerte du toit dit quoi trouver, et ne répète pas « en priorité » quand c’est fait', () => {
    const { e: e0, d } = avec();
    let e = ok(tracerPiece(e0, { x: d.x + 14, y: d.y + 14 }, { x: d.x + 17, y: d.y + 17 })).etat;
    e = ok(M.poserOuvertureAuPoint(e, 'porte', { x: d.x + 15.5, y: d.y + 17 }, 1)).etat;
    e = S.avancer(ok(M.reglerJour(e, 24)).etat, 0.1);
    const toit = (x: EtatJeu) => S.alertes(x).find((a) => a.id === 'toit')!;
    expect(toit(e).phrase).toMatch(/ta maison n’a pas encore de toit : il manque \d+ bottes de paille et \d+ bûches\. Coupe des herbes hautes/);
    expect(toit(e).ou).toBeDefined();
    const riche = { ...e, simulation: { ...e.simulation!, stocks: e.simulation!.stocks.map((s) => ({ ...s, contenu: { ...s.contenu, bois: 200, paille: 200, pierre: 50 } })) } };
    expect(toit(riche).phrase).toMatch(/mets ce chantier en priorité/);
    expect(toit(ok(S.prioriser(riche, e.maisons[0]!.id, 3)).etat).phrase).toMatch(/tout est là, encore \d+ jours d’ouvrage\.$/);
  });
});

it('il dort dans son lit et sous sa hutte, pas à côté', () => {
  const { e: e0, x, y } = maisonFinie();
  const lit = pret(ok(M.poserMeuble(e0, { type: 'paillasse', point: { x: x + 1, y: y + 1.2 }, angle: 0 })).etat);
  const coucher = (e: EtatJeu, meubleId: string): S.Gens => S.gens({ ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((p) => ({ ...p, x: x + 2.4, y: y + 2, activite: { genre: 'dormir' as const, etape: 'faire' as const, meubleId } })) } })[0]!;
  const g = coucher(lit, lit.meubles[0]!.id);
  const la = M.poseMonde(lit, lit.meubles[0]!);
  expect(g).toMatchObject({ x: la.x, y: la.y, pose: 'dort' });
  expect(g.dessin).toMatchObject({ x: la.x, y: la.y, angle: la.angle, pose: 'dormir_lit' });
  const hutte = pret(ok(M.poserExterieur(e0, { type: 'hutte_branches', point: { x: x - 4, y } })).etat);
  const h = hutte.exterieurs[0]!;
  expect(coucher(hutte, h.id)).toMatchObject({ x: h.x, y: h.y, abri: h.id });
});

it('seul, il ne garnit que le feu où il vit ; pas d’alerte tant qu’il reste une bûche quelque part', () => {
  const { e: e0, x, y } = maisonFinie();
  let e = ok(tracerPiece(e0, { x: x + 9, y }, { x: x + 13, y: y + 4 })).etat;
  e = ok(M.poserOuvertureAuPoint(e, 'porte', { x: x + 11, y: y + 4 }, 1)).etat;
  e = ok(M.poserMeuble(e, { type: 'foyer', point: { x: x + 11.5, y: y + 1 }, angle: 0 })).etat;
  e = ok(M.poserMeuble(e, { type: 'foyer', point: { x: x + 3.8, y: y + 1 }, angle: 0 })).etat;
  e = pret(ok(M.poserMeuble(e, { type: 'paillasse', point: { x: x + 1, y: y + 1.2 }, angle: 0 })).etat);
  const mien = e.meubles[1]!.id;
  // Tout le bois est dans le feu de la maison vide.
  e = { ...e, simulation: { ...e.simulation!, stocks: e.simulation!.stocks.map((s) => ({ ...s, contenu: s.objetId === e.meubles[0]!.id ? { bois: 8 } : Object.fromEntries(Object.entries(s.contenu).filter(([r]) => r !== 'bois')) })) } };
  e = ok(M.reglerJour(e, 41)).etat;
  expect(phrases(e).some((p) => p.startsWith('Plus de bois pour le feu'))).toBe(false);
  e = jours(e, 1);
  expect(S.stockDeLObjet(e, mien)!.contenu.bois).toBeGreaterThan(2);
});

describe('des ordres à la suite', () => {
  it('se font dans l’ordre donné, et la nuit il dort quand même', () => {
    const { e: e0 } = avec();
    let e = e0;
    for (const r of ['paille', 'pierre', 'bois', 'graines_plants'] as const) e = ok(S.ordonner(e, S.ID_JOUEUR, S.actionsSur(e, S.trouverOu(e, r)!.cible).find((a) => a.donne[0]?.[0] === r)!.demande)).etat;
    expect(e.simulation!.personnes[0]!.ordres).toHaveLength(4);
    expect(S.ouvrageDuJoueur(S.avancer(e, 0.1))!.phrase).toBe('Ramasse');
    expect(e.simulation!.taches[0]!.produit).toHaveProperty('paille');
    let pire = 0;
    for (let h = 0; h < 72; h++) {
      e = S.avancer(e, 1);
      pire = Math.max(pire, e.simulation!.personnes[0]!.besoins.sommeil);
    }
    expect(pire).toBeLessThan(0.85);
    expect(e.simulation!.personnes[0]!.ordres.length).toBeLessThan(4);
  });
});

it('les cases d’un champ couvertes par un chemin reviennent quand on l’enlève', () => {
  const { e: e0, d } = avec();
  const e = ok(S.creerChamp(e0, rect(d.x + 10, d.y + 20, 8, 8), 'ble')).etat;
  const bande = M.casesPinceauSol(e, [{ x: d.x + 10, y: d.y + 21 }, { x: d.x + 18, y: d.y + 21 }], 2);
  expect(S.champsSous(e, bande)).toBe(16);
  const chemin = S.avancer(ok(M.peindreSol(e, bande, 'gravier')).etat, 5);
  expect(S.champs(chemin)[0]!.cases).toHaveLength(48);
  expect(relu(chemin).parcelles).toEqual(chemin.simulation!.parcelles);
  const { dallages: _dallages, ...sans } = chemin;
  const rendu = S.avancer(sans, 0.1);
  expect(S.champs(rendu)[0]!.cases).toHaveLength(64);
  expect(S.champs(rendu)[0]!.cases[0]).toEqual({ x: d.x + 10, y: d.y + 20 });
});

it('jamais, de lui-même, il ne sème un champ que le gel prendra ; et le tracé le dit', () => {
  for (const culture of ['ble', 'legumes'] as const) for (const jour of [13, 15, 16, 17, 22, 23, 24, 25]) {
    const { e: e0, d } = avec();
    let e = jours(e0, jour);
    const cases = rect(d.x + 8, d.y + 20, 12, 8);
    const { tard } = S.trierChamp(e, cases, culture);
    const r = ok(S.creerChamp(e, cases, culture));
    if (tard) expect(r.avis).toBe(tard);
    e = r.etat;
    let seme = false;
    for (let h = 0; h < 24 * 8 && !seme; h += 3) {
      e = S.avancer(e, 3);
      const [c] = S.champs(e);
      seme = c!.phase === 'pousse';
      if (seme) expect(c!.perdu, `${culture} ${jour}`).toBeUndefined();
    }
    if (tard) expect(seme).toBe(false);
  }
}, 60000);
