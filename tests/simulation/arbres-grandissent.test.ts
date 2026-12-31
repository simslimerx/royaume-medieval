import { beforeAll, describe, expect, it } from 'vitest';
import { JOURS_ANNEE } from '../../src/carte/contrat';
import { CROISSANCE, TAILLES_ARBRE } from '../../src/donnees/croissance';
import { EXTERIEUR } from '../../src/donnees/exterieur';
import { RECETTES_EXTERIEUR } from '../../src/donnees/recettes';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import { JOURS_ADULTE, JOURS_TAILLE, ageDe, croissanceAu, croissanceDe, jeuneDe } from '../../src/modele/croissance';
import * as S from '../../src/simulation';
import { boisPlante } from '../../src/simulation/designation';
import { FRUITIERS } from '../../src/simulation/donnees/travaux';
import { fleuriAutour } from '../../src/simulation/ruches';
import { tracerPiece } from '../modele/outils';
import { brancher, nouvelle, ok, pret } from './joueur';
import { verifierComptes } from './verifier';

/** Un arbre que l'on plante naît petit, grossit pendant quatre ans, et donne d'autant plus de bois qu'il est grand. */
const J = S.ID_JOUEUR;
const ARBRES = Object.entries(EXTERIEUR).filter(([, f]) => f.categorie === 'arbre').map(([type]) => type);
const recolte = (e: EtatJeu, r: 'bois' | 'fruits' = 'bois'): number => e.simulation!.bilan.recolte[r] ?? 0;
const action = (e: EtatJeu, exterieurId: string, id: string) => S.actionsSur(e, { exterieurId }).find((x) => x.id === id);
const relu = (e: EtatJeu): EtatJeu => { const r = ok(M.deserialiser(M.serialiser(e))); expect(r.reparations).toEqual([]); return r.etat; };
const place = (e: EtatJeu, dx = 12, dy = 20): { x: number; y: number } => { const d = M.carteDe(e)!.depart; return { x: d.x + dx, y: d.y + dy }; };
const poser = (e: EtatJeu, type: string, dx = 12, dy = 20): { e: EtatJeu; id: string } => { const r = ok(M.poserExterieur(e, { type, point: place(e, dx, dy) })); return { e: r.etat, id: r.etat.exterieurs.at(-1)!.id }; };
const jusqua = (e: EtatJeu, fini: (e: EtatJeu) => boolean, pas = 1 / 4, max = 24 * 12): EtatJeu => {
  for (let h = 0; h < max; h += pas) { if (fini(e)) return e; e = S.avancer(e, pas); }
  throw new Error('jamais fini');
};
const PLEIN = { bois: 60, graines_plants: 40, pain: 400 };
const garni = (e: EtatJeu): EtatJeu => ({ ...e, simulation: { ...e.simulation!, bilan: { ...e.simulation!.bilan, depart: { ...e.simulation!.bilan.depart, ...PLEIN } }, stocks: e.simulation!.stocks.map((x, i) => (i ? x : { ...x, contenu: { ...x.contenu, ...PLEIN } })) } });
const faitDe = (e: EtatJeu, id: string) => e.simulation!.faits!.find((f) => f.id === id);
/** Un arbre en terre depuis tant de jours : comme s'il avait été planté ce jour-là, sans faire vivre les années. */
function age(type: string, jours: number, dx = 12): { e: EtatJeu; id: string } {
  const { e, id } = poser(nouvelle(1), type, dx);
  const fini = pret(e);
  const jour = 200;
  const faits = fini.simulation!.faits!.map((f) => (f.id === id ? { ...f, plante: Math.round((jour - jours) * 1440) } : f));
  const etat = { ...fini, horloge: { ...fini.horloge, jour, heure: 0 }, simulation: { ...fini.simulation!, faits } };
  return { e: etat, id };
}
/** Planté pour de bon par le joueur, dans une partie neuve. */
let vrai: { avant: EtatJeu; e: EtatJeu; id: string };
beforeAll(() => {
  brancher();
  const { e, id } = poser(garni(nouvelle(1)), 'chene');
  vrai = { avant: e, e: jusqua(e, (x) => !!faitDe(x, id)), id };
}, 120_000);

describe('la taille ne dépend que de l’âge', () => {
  it('six tailles en quatre ans, quel que soit le jour où on le plante', () => {
    for (let plante = 0; plante < 2 * JOURS_ANNEE; plante += 0.75) {
      let avant = croissanceAu(plante, plante);
      expect(avant.taille).toBe(1);
      for (let j = 0; j <= 4 * JOURS_ANNEE; j += 0.5) {
        const c = croissanceAu(plante, plante + j);
        expect(c.taille - avant.taille).toBeGreaterThanOrEqual(0);
        expect(c.taille - avant.taille).toBeLessThanOrEqual(1);
        expect(c.couronne).toBeGreaterThanOrEqual(avant.couronne);
        expect(c.couronne - avant.couronne, 'aucun saut visible').toBeLessThan(0.06);
        // L'hiver, il dort.
        if ((plante + j) % JOURS_ANNEE >= 38 && (plante + j) % JOURS_ANNEE < 47.5) expect(croissanceAu(plante, plante + j + 0.4).couronne).toBe(c.couronne);
        avant = c;
      }
      expect(avant).toMatchObject({ taille: 6, couronne: 1, adulte: 0 });
      // Planté pendant l'hiver, il est grand à la fin du dernier automne ; sinon, quatre ans jour pour jour.
      expect(croissanceAu(plante, plante + 4 * JOURS_ANNEE - 10.5).taille).toBe(5);
    }
    expect(JOURS_ADULTE).toBe(152);
    expect(JOURS_TAILLE).toBeCloseTo(30.4);
  });
  it('ce qu’il annonce arrive : la taille suivante et l’âge adulte tombent le jour dit', () => {
    for (let plante = 0; plante < JOURS_ANNEE; plante += 1.3) for (const j of [0, 10, 40.2, 77, 130, 170]) {
      const c = croissanceAu(plante, plante + j);
      if (c.taille === 6) continue;
      expect(croissanceAu(plante, plante + j + c.suivante + 0.001).taille, `${plante}+${j}`).toBe(c.taille + 1);
      expect(croissanceAu(plante, plante + j + c.suivante - 0.01).taille).toBe(c.taille);
      expect(croissanceAu(plante, plante + j + c.adulte + 0.001).taille).toBe(6);
      expect(croissanceAu(plante, plante + j + c.adulte - 0.01).taille).toBe(5);
    }
  });
  it('la table va toujours en montant, et finit à l’arbre de toujours', () => {
    expect(TAILLES_ARBRE).toHaveLength(6);
    for (const k of ['couronne', 'bois', 'fruits'] as const) for (let i = 1; i < 6; i++) expect(TAILLES_ARBRE[i]![k]).toBeGreaterThanOrEqual(TAILLES_ARBRE[i - 1]![k]);
    expect(TAILLES_ARBRE[5]).toMatchObject({ couronne: 1, bois: 1, fruits: 1, souche: true, tuteur: false });
  });
});

describe('du bois selon la taille', () => {
  it.each(ARBRES)('%s : jamais plus que ce que la plantation a coûté si l’on coupe aussitôt, et attendre rapporte toujours plus', (type) => {
    const par = TAILLES_ARBRE.map((fiche) => boisPlante({ type }, { fiche }));
    expect(par[0]).toBe(0);
    expect(par[0]!).toBeLessThanOrEqual(RECETTES_EXTERIEUR[type]!.materiaux.bois ?? 0);
    expect(par[5]).toBe(boisPlante({ type }, null));
    // Bûches par jour d'attente, à l'instant où il atteint chaque taille : couper trop tôt puis replanter n'est jamais la bonne affaire.
    const cout = RECETTES_EXTERIEUR[type]!.materiaux.bois ?? 0;
    const parJour = par.map((n, i) => (i ? (n - cout) / (i * JOURS_TAILLE) : 0));
    expect(Math.max(...parJour)).toBe(parJour[5]);
  });
  it.each([0, 45, 80, 120, 155, 200])('planté il y a %d jours : la carte annonce le compte, qui arrive juste, en trois temps', { timeout: 60_000 }, (jours) => {
    const { e: e0, id } = age('chene', jours);
    const c = ageDe(e0, id)!;
    const attendu = Math.round(27 * c.fiche.bois);
    const a = action(e0, id, 'couper')!;
    expect(a.possible).toBe(true);
    expect(a.donne).toEqual(attendu ? [['bois', attendu]] : []);
    let e = ok(S.ordonner(e0, J, a.demande)).etat;
    const vus: number[] = [];
    let avant = recolte(e);
    e = jusqua(e, (x) => { if (recolte(x) !== avant) { vus.push(recolte(x) - avant); avant = recolte(x); } return !x.exterieurs.some((q) => q.id === id); }, 1 / 12);
    expect(vus.reduce((s, n) => s + n, 0)).toBe(attendu);
    expect(vus).toHaveLength(attendu ? 3 : 0);
    // La souche suit : trop jeune, son pied vient avec lui.
    const la = e0.exterieurs.find((q) => q.id === id)!;
    const marque = e.simulation!.marques.find((m) => Math.hypot(m.x - la.x, m.y - la.y) < 0.1);
    expect(marque!.genre).toBe(c.fiche.souche ? 'souche' : 'terre_nue');
    expect(e.simulation!.entames).toBeUndefined();
    expect(faitDe(e, id)).toBeUndefined();
    verifierComptes(e);
  });
  it('désigné petit et coupé plus tard, il donne son bois du jour ; entamé, il ne grandit plus', { timeout: 60_000 }, () => {
    // À une demi-journée de sa deuxième taille.
    const { e: e0, id } = age('chene', 0);
    const plante = croissanceAu(200, 200).suivante;
    const veille = { ...e0, simulation: { ...e0.simulation!, faits: e0.simulation!.faits!.map((f) => (f.id === id ? { ...f, plante: Math.round((200.1 - plante) * 1440) } : f)), personnes: e0.simulation!.personnes } };
    expect(ageDe(veille, id)!.taille).toBe(1);
    const d = ok(S.designer(veille, { genre: 'abattre', exterieurId: id })).etat;
    const loin = { ...d, simulation: { ...d.simulation!, importances: { abattre: 0 as const } } };
    const plus = S.avancer(loin, 5);
    expect(ageDe(plus, id)!.taille).toBe(2);
    expect(plus.simulation!.taches[0]!.produit.bois).toBe(4);
    // Tombé, puis laissé là des mois.
    const { e: f0, id: f } = age('chene', 100);
    let t = ok(S.ordonner(f0, J, { genre: 'abattre', exterieurId: f })).etat;
    t = jusqua(t, (x) => !!x.simulation!.entames?.length, 1 / 12);
    const la = ageDe(t, f)!;
    t = ok(S.annulerTache(t, action(t, f, 'couper')!.tacheId!)).etat;
    const apres = relu({ ...t, horloge: { ...t.horloge, jour: t.horloge.jour! + 90 } });
    expect(ageDe(apres, f)).toEqual(la);
    expect(action(apres, f, 'couper')!.donne).toEqual(action(t, f, 'couper')!.donne);
  });
});

describe('des branches à son pied, des fruits', () => {
  it('une branche de plus par an, puis ce que donne tout arbre', () => {
    const [a] = CROISSANCE.branches;
    expect([5, 60, 110, 170, 200].map((j) => { const { e, id } = age('hetre', j); return action(e, id, 'ramasser')!.donne; })).toEqual([[['bois', a]], [['bois', 2]], [['bois', 3]], [['bois', 3]], [['bois', 4]]]);
  });
  it('ramassées, elles reviennent en quatre jours, sans une de trop ; pas moyen d’en prendre plus à côté', { timeout: 60_000 }, () => {
    const { e: e0, id } = age('hetre', 60);
    let e = ok(S.ordonner(e0, J, action(e0, id, 'ramasser')!.demande)).etat;
    e = jusqua(e, (x) => !x.simulation!.taches.length);
    expect(recolte(e) - recolte(e0)).toBe(2);
    expect(action(e, id, 'ramasser')).toMatchObject({ possible: false, revient: 4 });
    const arbre = e.exterieurs.find((x) => x.id === id)!;
    const sol = S.designer(e0, { genre: 'glaner', ressource: 'bois', point: { x: arbre.x + 1, y: arbre.y }, quantite: 8 });
    expect(sol.ok).toBe(false);
    e = S.avancer(e, 24 * 4 + 2);
    expect(action(e, id, 'ramasser')).toMatchObject({ possible: true, donne: [['bois', 2]] });
  });
  it.each(Object.entries(FRUITIERS))('%s : rien avant la quatrième taille, puis la récolte grandit', { timeout: 60_000 }, (type, { saison, paniers }) => {
    const debut = { printemps: 192, ete: 204, automne: 218, hiver: 230 }[saison] + 2;
    const cueillis = [60, 110, 140, 200].map((j) => {
      const { e, id } = age(type, j);
      const faits = e.simulation!.faits!.map((f) => (f.id === id ? { ...f, plante: (debut - j) * 1440 } : f));
      const x = S.avancer({ ...e, horloge: { ...e.horloge, jour: debut }, simulation: { ...e.simulation!, faits } }, 1);
      const a = action(x, id, 'cueillir');
      if (!a) return [croissanceDe(x, id)?.taille ?? 6, 0];
      const apres = jusqua(ok(S.ordonner(x, J, a.demande)).etat, (q) => recolte(q, 'fruits') > 0);
      return [croissanceDe(x, id)?.taille ?? 6, recolte(apres, 'fruits')];
    });
    for (const [taille, n] of cueillis) expect(n, `taille ${taille}`).toBe(Math.round(paniers * TAILLES_ARBRE[taille! - 1]!.fruits));
    expect(cueillis[0]![1]).toBe(0);
    expect(cueillis[3]![1]).toBe(paniers);
  });
});

describe('dans une vraie partie', () => {
  it('planté par quelqu’un, il part de la pousse ; déplacé, il garde son âge ; copié, c’est une autre pousse', () => {
    const { avant, e, id } = vrai;
    // Avant d'être en terre, il se montre déjà petit, et ne donne rien.
    expect(jeuneDe(avant, avant.exterieurs.at(-1)!)).toMatchObject({ taille: 1 });
    expect(Math.abs(faitDe(e, id)!.plante! - M.jourDe(e) * 1440)).toBeLessThanOrEqual(15);
    expect(croissanceDe(e, id)).toMatchObject({ taille: 1, branches: 1 });
    // Il a coûté une bûche ; coupé aussitôt, il n'en rend aucune.
    expect(action(e, id, 'couper')!.donne).toEqual([]);
    const vieux = S.avancer(e, 24 * 3);
    const bouge = S.avancer(ok(M.deplacerExterieur(vieux, id, place(vieux, 18, 22))).etat, 2);
    expect(faitDe(bouge, id)!.plante).toBe(faitDe(e, id)!.plante);
    expect(ageDe(bouge, id)!.age).toBeGreaterThan(3);
    const copie = ok(M.dupliquerExterieur(vieux, id)).etat;
    const autre = copie.exterieurs.at(-1)!.id;
    expect(ageDe(copie, autre)).toBeNull();
    const fini = jusqua(copie, (x) => !!faitDe(x, autre));
    expect(ageDe(fini, autre)!.age).toBeLessThan(0.5);
    expect(ageDe(fini, id)!.age).toBeGreaterThan(3);
    verifierComptes(fini);
  });
  it('arraché puis « Annuler » : le même arbre, avec son âge ; « Refaire » l’enlève de nouveau', () => {
    const { e, id } = vrai;
    let h = M.creerHistorique(e);
    h = M.pousser(h, ok(M.supprimerExterieur(e, id)).etat);
    h = M.passerLeTemps(h, S.avancer(h.present, 3));
    expect(ageDe(h.present, id)).not.toBeNull();
    const rendu = S.avancer(M.annuler(h).present, 1);
    expect(rendu.simulation!.chantiers).toEqual([]);
    expect(faitDe(rendu, id)!.plante).toBe(faitDe(e, id)!.plante);
    expect(faitDe(rendu, id)!.enTrop).toBeUndefined();
    const encore = M.refaire(M.annuler(h)).present;
    const parti = S.avancer(encore, 9);
    expect(parti.exterieurs.some((x) => x.id === id)).toBe(false);
    // On se souvient de lui tant qu'« Annuler » peut le rendre ; rouvrir la partie l'oublie.
    expect(faitDe(parti, id)!.enTrop).toBeDefined();
    expect(faitDe(relu(parti), id)).toBeUndefined();
    expect(recolte(parti)).toBe(recolte(e));
  });
  it.each([0, 0.2, 0.5, 0.8].flatMap((part) => [3, 48].map((h) => [part, h] as const)))('entamé à %s, arraché, rendu après %s h : « Annuler » rend l’arbre que l’on avait, et pas une bûche de plus', { timeout: 60_000 }, (part, heures) => {
    const { e: jeune, id } = age('chene', 100);
    // Un arbre d'avant ce changement, sans date : adulte.
    const vieux: EtatJeu = { ...jeune, simulation: { ...jeune.simulation!, faits: jeune.simulation!.faits!.map(({ plante: _p, ...f }) => f) } };
    for (const [e0, total] of [[vieux, 27], [jeune, 8]] as const) {
      expect(action(e0, id, 'couper')!.donne).toEqual([['bois', total]]);
      const avance = (x: EtatJeu): number => action(x, id, 'couper')!.avancement ?? 0;
      const demande = ok(S.ordonner(e0, J, { genre: 'abattre', exterieurId: id })).etat;
      const entame = part ? jusqua(demande, (x) => avance(x) >= part) : e0;
      const avant = ageDe(entame, id);
      let h = M.pousser(M.creerHistorique(entame), ok(M.supprimerExterieur(entame, id)).etat);
      h = M.passerLeTemps(h, S.avancer(h.present, heures));
      expect(recolte(h.present)).toBe(recolte(entame));
      const rendu = M.annuler(h).present;
      for (const x of [rendu, S.avancer(rendu, 2)]) {
        // Le même : son âge, sa taille à l'écran, et ce qu'il lui reste de bois.
        expect(x.simulation!.chantiers).toEqual([]);
        expect(ageDe(x, id)?.taille).toBe(avant?.taille);
        expect(jeuneDe(x, x.exterieurs.find((y) => y.id === id)!)?.taille).toBe(avant?.taille);
      }
      const fin = jusqua(ok(S.ordonner(rendu, J, { genre: 'abattre', exterieurId: id })).etat, (x) => !x.exterieurs.some((y) => y.id === id));
      expect(recolte(fin) - recolte(e0)).toBe(total);
      verifierComptes(fin);
    }
  });
  it('cueilli, arraché puis « Annuler » : on ne le cueille pas deux fois la même année', { timeout: 60_000 }, () => {
    const jour = 192 + 28;
    const { e: e0, id } = age('pommier', 200);
    let e = S.avancer({ ...e0, horloge: { ...e0.horloge, jour } }, 1);
    e = jusqua(ok(S.ordonner(e, J, action(e, id, 'cueillir')!.demande)).etat, (x) => recolte(x, 'fruits') > 0);
    expect(action(e, id, 'cueillir')).toBeUndefined();
    let h = M.pousser(M.creerHistorique(e), ok(M.supprimerExterieur(e, id)).etat);
    h = M.passerLeTemps(h, S.avancer(h.present, 2));
    const rendu = S.avancer(M.annuler(h).present, 1);
    expect(rendu.exterieurs.some((x) => x.id === id)).toBe(true);
    expect(action(rendu, id, 'cueillir')).toBeUndefined();
    expect(rendu.simulation!.fruitiers).toEqual(e.simulation!.fruitiers);
  });
  it('pas encore planté, il ne se coupe pas : pas une bûche d’un chantier', () => {
    const { e, id } = poser(garni(nouvelle(1)), 'chene');
    for (const x of [e, S.avancer(e, 0.1)]) {
      expect(S.designer(x, { genre: 'abattre', exterieurId: id })).toMatchObject({ ok: false, raison: 'Cet arbre n’est pas encore planté.' });
      expect(S.ordonner(x, J, { genre: 'abattre', exterieurId: id }).ok).toBe(false);
    }
  });
  it('une pousse désignée s’enregistre et se rouvre, sa tâche avec', () => {
    const { e, id } = age('chene', 0);
    const d = ok(S.designer(e, { genre: 'abattre', exterieurId: id })).etat;
    expect(d.simulation!.taches[0]!.produit).toEqual({});
    expect(relu(d).simulation!.taches).toEqual(d.simulation!.taches);
  });
  it('enregistré et rouvert, il garde son âge ; relu par une version qui ne le connaît pas, il est adulte', () => {
    const { e, id } = vrai;
    expect(relu(e).simulation).toEqual(JSON.parse(JSON.stringify(e.simulation)));
    const sansDate = { ...e, simulation: { ...e.simulation!, faits: e.simulation!.faits!.map(({ plante: _p, ...f }) => f) } };
    expect(jeuneDe(sansDate, sansDate.exterieurs.find((x) => x.id === id)!)).toBeUndefined();
    expect(action(sansDate, id, 'couper')!.donne).toEqual([['bois', 27]]);
    expect(action(sansDate, id, 'ramasser')!.donne).toEqual([['bois', 4]]);
  });
  it('son pied tient dès le premier jour la place de l’adulte : jamais un arbre dans un mur', () => {
    const { e, id } = age('chene', 0);
    const a = e.exterieurs.find((x) => x.id === id)!;
    const mur = (x: number) => tracerPiece(e, { x, y: a.y - 2 }, { x: x + 4, y: a.y + 2 });
    expect(mur(a.x + 0.2).ok).toBe(false);
    expect(mur(a.x + 0.6).ok).toBe(true);
  });
  it('trop petit, il ne fleurit pas pour les ruches', () => {
    const fleuri = (jours: number): boolean => { const { e, id } = age('pommier', jours); return fleuriAutour(e, e.exterieurs.find((x) => x.id === id)!); };
    expect([fleuri(20), fleuri(80), fleuri(130), fleuri(210)]).toEqual([false, false, true, true]);
  });
});

describe('un verger, huit ans', () => {
  it('rien ne dérive : tailles, bois et registre sont ceux du calcul, et le découpage du temps n’y change rien', { timeout: 120_000 }, () => {
    const types = ['chene', 'pommier', 'sapin', 'cerisier'];
    let e = nouvelle(1);
    const ids: string[] = [];
    types.forEach((t, i) => { const r = poser(e, t, 8 + i * 6, 22); e = r.e; ids.push(r.id); });
    e = pret(e);
    // La santé des gens n'est pas la question : on ne garde que le monde, sans personne pour y mourir de faim.
    const faits = e.simulation!.faits!.map((f) => (ids.includes(f.id) ? { ...f, plante: 600 } : f));
    e = { ...e, simulation: { ...e.simulation!, faits, personnes: [] } };
    let petit = e;
    for (let an = 0; an < 8; an++) for (const morceau of [20, 28]) {
      e = S.avancer(e, 24 * morceau);
      const c = ids.map((id) => ageDe(e, id)!);
      const jour = M.jourDe(e);
      for (const x of c) expect(x).toEqual(croissanceAu(600 / 1440, Math.floor(jour * 1440 + 1e-6) / 1440));
      expect(e.simulation!.faits!.filter((f) => ids.includes(f.id)).map((f) => f.plante)).toEqual([600, 600, 600, 600]);
      if (jour >= 4 * JOURS_ANNEE + 1) expect(c.every((x) => x.taille === 6)).toBe(true);
    }
    const depart = petit;
    for (let h = 0; h < 24 * 40; h += 7.5) petit = S.avancer(petit, 7.5);
    expect(petit.simulation).toEqual(S.avancer(depart, 24 * 40).simulation);
    expect(e.exterieurs).toHaveLength(petit.exterieurs.length);
  });
});
