import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { nouvellePersonne } from '../../src/simulation/gens';
import { avec, brancher, designerProche, jours, ok, phrases, pret, proches, rallier, rect, refus } from './joueur';
import { verifierComptes } from './verifier';
import { tracerPiece } from '../modele/outils';

brancher();
const J = S.ID_JOUEUR;
const lui = (e: EtatJeu, id = J) => e.simulation!.personnes.find((p) => p.id === id)!;
/** Personne ne s'engage encore : on ajoute quelqu'un à la main, pour vérifier la hiérarchie. */
const avecQuelquUn = (e: EtatJeu, statut: 'solde' | 'libre', dx: number, dy: number): EtatJeu => {
  const p = lui(e);
  const q = nouvellePersonne({ id: 'aubin', nom: 'Aubin', statut, vocation: 'bucheron', metiers: { bucheron: 1 }, x: p.x + dx, y: p.y + dy });
  return { ...e, simulation: { ...e.simulation!, personnes: [...e.simulation!.personnes, q] } };
};

describe('ordres directs au personnage', () => {
  it('suit sa file dans l’ordre, avant les tâches désignées', () => {
    let { e, d } = avec();
    e = designerProche(e, 'arbre', 'abattre').e;
    const ici = { x: d.x + 5.5, y: d.y + 5.5 };
    const la = { x: d.x + 33.5, y: d.y + 5.5 };
    e = ok(S.ordonner(e, J, { genre: 'aller', vers: ici })).etat;
    e = ok(S.ordonner(e, J, { genre: 'aller', vers: la }, { file: true })).etat;
    const vus: string[] = [];
    for (let i = 0; i < 60 * 6; i++) {
      e = S.avancer(e, 1 / 60);
      const p = lui(e);
      if (Math.hypot(p.x - ici.x, p.y - ici.y) < 0.8 && !vus.includes('ici')) vus.push('ici');
      if (Math.hypot(p.x - la.x, p.y - la.y) < 0.8 && !vus.includes('la')) vus.push('la');
      if (p.activite.genre === 'travailler' && !vus.includes('arbre')) vus.push('arbre');
    }
    expect(vus).toEqual(['ici', 'la', 'arbre']);
    expect(lui(e).ordres).toEqual([]);
  });

  it('coupe l’arbre qu’on lui montre, puis porte où on lui dit', () => {
    let { e, d } = avec();
    const s = proches(e, 'arbre', 1)[0]!;
    e = ok(S.ordonner(rallier(e, s), J, { genre: 'abattre', sauvageId: s.id })).etat;
    expect(e.simulation!.taches[0]!.pour).toBe(J);
    e = jours(e, 2);
    expect(M.sauvageDe(e, s.id)).toBeUndefined();
    e = pret(ok(M.poserExterieur(e, { type: 'bucher', point: { x: d.x + 30, y: d.y + 30 } })).etat);
    const tas = S.stocks(e).find((x) => x.genre === 'sol' && !x.baluchon)!;
    const bucher = S.stocks(e).find((x) => x.genre === 'reserve')!;
    e = jours(ok(S.ordonner(e, J, { genre: 'porter', ressource: 'bois', de: tas.id, vers: bucher.id })).etat, 1);
    expect(S.stocks(e).find((x) => x.id === bucher.id)!.contenu.bois).toBeGreaterThanOrEqual(tas.contenu.bois! - 1e-6);
    verifierComptes(e);
  });

  it('s’occupe du champ qu’on lui montre, mange et dort sur ordre', () => {
    let { e, d } = avec();
    e = ok(S.creerChamp(e, rect(d.x + 12, d.y + 24, 4, 4), 'legumes')).etat;
    const id = S.champs(e)[0]!.id;
    e = ok(S.reglerAutonomie(e, J, false)).etat;
    expect(S.champs(jours(e, 1))[0]!.phase).toBe('friche');
    e = jours(ok(S.ordonner(e, J, { genre: 'champ', parcelleId: id })).etat, 1);
    expect(S.champs(e)[0]!.phase).toBe('bechee');
    e = ok(S.ordonner(e, J, { genre: 'dormir' })).etat;
    e = ok(S.ordonner(e, J, { genre: 'manger' }, { file: true })).etat;
    const vus = new Set<string>();
    for (let i = 0; i < 24 * 6; i++) vus.add(lui((e = S.avancer(e, 1 / 6))).activite.genre);
    expect([...vus]).toEqual(expect.arrayContaining(['dormir', 'manger']));
    expect(lui(e).ordres).toEqual([]);
  });

  it('un ordre impossible s’oublie avec sa raison', () => {
    let { e, d } = avec();
    refus(S.ordonner(e, J, { genre: 'champ', parcelleId: 'parcelle-99' }));
    refus(S.ordonner(e, 'personne', { genre: 'manger' }));
    e = pret(ok(tracerPiece(e, { x: d.x + 14, y: d.y + 14 }, { x: d.x + 18, y: d.y + 18 })).etat);
    e = S.avancer(ok(S.ordonner(e, J, { genre: 'aller', vers: { x: d.x + 16, y: d.y + 16 } })).etat, 0.5);
    expect(lui(e).ordres).toEqual([]);
    expect(phrases(e).some((x) => /^Aucun chemin : cet endroit est enfermé. Perce une porte/.test(x))).toBe(true);
  });

  it('la faim interrompt un ordre sans le faire oublier', () => {
    const r = designerProche(avec().e, 'rocher', 'enlever_rocher');
    let e = ok(S.ordonner(r.e, J, { genre: 'tache', tacheId: r.tacheId })).etat;
    e = { ...e, simulation: { ...e.simulation!, taches: e.simulation!.taches.map((t) => ({ ...t, heures: 60 })), personnes: [{ ...lui(e), besoins: { ...lui(e).besoins, faim: 0.79 } }] } };
    const vus: string[] = [];
    for (let i = 0; i < 60 * 12; i++) {
      e = S.avancer(e, 1 / 60);
      const g = lui(e).activite.genre;
      if (vus[vus.length - 1] !== g) vus.push(g);
    }
    expect(vus).toContain('manger');
    expect(vus.slice(vus.indexOf('manger'))).toContain('travailler');
    expect(lui(e).ordres).toHaveLength(1);
  });

  it('un ordre permanent fait couper du bois chaque jour dans une zone, sans rien désigner', () => {
    let { e } = avec();
    const s = proches(e, 'arbre', 1)[0]!;
    e = ok(M.agrandirTerrain(rallier(e, s), M.casesDuPinceau(e, [s], 12))).etat;
    e = ok(S.donnerConsignes(e, J, [{ travaux: ['abattre'], zone: { x: s.x, y: s.y, rayon: 12 } }])).etat;
    e = jours(e, 5);
    expect(e.carte!.sauvages.filter((x) => x.parTravail).length).toBeGreaterThan(1);
    expect(lui(ok(S.donnerConsignes(e, J, [])).etat).consignes).toEqual([]);
    verifierComptes(e);
  });
});

describe('les autres', () => {
  it('à portée de voix, il obéit ; trop loin, l’ordre attend qu’on le rejoigne', () => {
    const { e, d } = avec();
    const vers = { x: d.x + 6.5, y: d.y + 6.5 };
    const pres = ok(S.ordonner(avecQuelquUn(e, 'solde', 5, 0), 'aubin', { genre: 'aller', vers }));
    expect(pres.avis).toBeUndefined();
    expect(lui(pres.etat, 'aubin').ordres[0]).toMatchObject({ donnePar: J, transmis: true });

    const r = ok(S.ordonner(avecQuelquUn(e, 'solde', 19, 0), 'aubin', { genre: 'aller', vers }));
    expect(r.avis).toBe('Il n’entend pas : approche-toi, ou il le recevra à son retour.');
    let loin = ok(S.donnerConsignes(r.etat, 'aubin', [{ travaux: ['ranger'] }])).etat;
    expect(phrases(loin)).toContain('Aubin n’a pas entendu ton ordre : approche-toi, ou il le recevra à son retour.');
    expect(S.gens(loin).find((g) => g.id === 'aubin')).toMatchObject({ enAttente: true, aPortee: false });
    loin = S.avancer(ok(S.ordonner(loin, J, { genre: 'prevenir', personneId: 'aubin' })).etat, 4);
    expect(lui(loin, 'aubin').consignes).toEqual([{ travaux: ['ranger'] }]);
    expect(lui(loin, 'aubin').ordres.every((o) => o.transmis)).toBe(true);
    expect(lui(loin).ordres).toEqual([]);
  });

  it('à la solde : prend les tâches désignées, sinon suit sa vocation', () => {
    const e = avecQuelquUn(avec().e, 'solde', 3, 0);
    const libre = S.avancer(e, 1);
    expect(lui(libre, 'aubin').activite.genre).toBe('vaquer');
    expect(S.gens(libre).find((g) => g.id === 'aubin')!.phrase).toBe('Repère les arbres à couper');
    expect(lui(libre).activite.genre).toBe('oisif');
    expect(S.marquesAuSol(jours(designerProche(e, 'arbre', 'abattre').e, 2)).length).toBeGreaterThan(0);
  });

  it('libre : ne se commande pas, ne prend ni les tâches ni les réserves du joueur', () => {
    let e = avecQuelquUn(designerProche(avec().e, 'arbre', 'abattre').e, 'libre', 3, 0);
    expect(refus(S.ordonner(e, 'aubin', { genre: 'manger' }))).toBe('Aubin n’est pas à ton service et mène sa propre vie.');
    e = ok(S.reglerAutonomie(e, J, false)).etat;
    for (let i = 0; i < 24; i++) {
      e = S.avancer(e, 1);
      expect(['vaquer', 'oisif', 'dormir', 'souffler']).toContain(lui(e, 'aubin').activite.genre);
    }
    expect(e.simulation!.taches[0]!.fait).toBe(0);
  });
});
