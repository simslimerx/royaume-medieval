import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { Cible, EtatJeu } from '../../src/jeu/contrat';
import { contexte } from '../../src/jeu/interface/actions';
import { aChercher, chercher } from '../../src/jeu/interface/chercher';
import { lireMeublePose, lireSorte, ouverture, sortesOffertes, versionsOffertes } from '../../src/jeu/interface/meubler/donnees';
import { avecMeuble } from '../../src/jeu/interface/meubler/exemple';
import { RUBRIQUES, RUBRIQUES_BATIR, RUBRIQUES_JARDIN, prixNeuf, sorte, sortesDe, versionsDe } from '../../src/jeu/interface/meubler/rubriques';
import { allumer } from '../../src/jeu/interface/morceaux';
import { sansCaravane } from '../../src/jeu/interface/royaume/exemple';
import { catalogue } from '../../src/jeu/interface/tiroirs/contenus';
import { cleOffre, niveauDeFiche, offre, tamiser } from '../../src/jeu/interface/tiroirs/offre';
import { entreesDe } from '../../src/catalogue/index';
import { brancherCarte, carteDe, nouvellePartieCarte } from '../../src/modele';
import { activerNiveaux, commencer, estOffert, niveauDesChoses, niveauObjet, ouvertesAuNiveau, visibleAuNiveau } from '../../src/simulation';
import { NIVEAUX_OBJETS } from '../../src/simulation/donnees/niveaux-objets';
import { meublesDuMarchand } from '../../src/simulation/mobilier';
import { ouvrir } from '../../src/simulation/monde';
import { tracerPiece } from '../modele/outils';
import { modelesDe } from '../../src/jeu/interface/construire/modeles';
import { MAISON } from '../../src/jeu/interface/construire/sections';
import { telephone } from './outils';

let eteint: EtatJeu;
let base: EtatJeu;
beforeAll(() => {
  brancherCarte(generateur, climatPour);
  const r = commencer(nouvellePartieCarte({ taille: 'petite', graine: 7 }));
  if (!r.ok) throw new Error(r.raison);
  eteint = allumer(sansCaravane(r.etat), true, false);
  const n = activerNiveaux(eteint);
  if (!n.ok) throw new Error(n.raison);
  base = n.etat;
});
/** Le même pays, à ce niveau-là. Le dernier d'un rang suit l'avoir : on ne s'en sert pas ici. */
const au = (niveau: number, e = base): EtatJeu => ({ ...e, simulation: { ...e.simulation!, richesse: { ...e.simulation!.richesse!, niveau, rang: Math.ceil(niveau / 5) } } });
const TOUTES = [...RUBRIQUES, ...RUBRIQUES_JARDIN, ...Object.values(RUBRIQUES_BATIR)];
const offertes = (e: EtatJeu) => TOUTES.flatMap((r) => sortesOffertes(e, r).flatMap((s) => versionsOffertes(e, s)));

describe('trois niveaux d’avance, dans tous les tiroirs', () => {
  it('éteint : les mêmes cartes, les mêmes versions, dans le même ordre', () => {
    for (const r of TOUTES) {
      expect(sortesOffertes(eteint, r)).toEqual(sortesDe(r));
      for (const s of sortesDe(r)) expect(versionsOffertes(eteint, s)).toEqual(versionsDe(s));
    }
    expect(offre(eteint, { source: 'mur', id: 'marbre' })).toEqual({ visible: true, permis: true });
  });
  it('au niveau 1 puis au niveau 8, rien au-delà de trois niveaux, et tout ce qui est offert est permis', () => {
    for (const n of [1, 8, 13, 22]) {
      const e = au(n);
      expect(niveauDesChoses(e)).toBe(n);
      const l = offertes(e);
      const ids = new Set(l.map((x) => cleOffre(x)));
      for (const r of TOUTES) for (const s of sortesDe(r)) for (const x of versionsDe(s)) expect(ids.has(cleOffre(x)), `${n} ${cleOffre(x)}`).toBe(visibleAuNiveau(cleOffre(x), n));
      for (const x of l) expect([cleOffre(x), offre(e, x).permis]).toEqual([cleOffre(x), true]);
    }
    expect(offertes(au(1)).length).toBeLessThan(offertes(au(13)).length);
  });
  it('chaque fiche des tiroirs a un nom que les règles connaissent, et une seule famille', () => {
    for (const r of TOUTES) for (const s of sortesDe(r)) for (const x of versionsDe(s)) {
      expect(niveauObjet(cleOffre(x)), cleOffre(x)).not.toBeNull();
      const [f, id] = cleOffre(x).split('/') as [keyof typeof NIVEAUX_OBJETS, string];
      expect(NIVEAUX_OBJETS[f][id]).toBeDefined();
    }
  });
  it('du moins cher au plus cher, cartes et versions', () => {
    const e = au(13);
    for (const r of TOUTES) {
      const prix = sortesOffertes(e, r).map((s) => versionsOffertes(e, s).map((x) => prixNeuf(x.id, s.dehors, s.batir)));
      for (const p of prix) expect(p).toEqual([...p].sort((a, b) => a - b));
      expect(prix.map((p) => p[0])).toEqual(prix.map((p) => p[0]!).sort((a, b) => a - b));
    }
  });
  it('la liste s’ouvre au niveau du joueur', () => {
    const e = au(8);
    const { versions } = lireSorte(e, sorte('lit')!);
    const vise = versions[ouverture(versions, 8, (v) => niveauDeFiche(v.entree))]!;
    expect(vise.type).toBe('lit_planches');
    expect(versions.at(-1)!.type).toBe('lit_bois');
  });
});

describe('ce qui manquait à l’échelle', () => {
  it('chaque objet du catalogue a son niveau', () => {
    const sans = catalogue.sections.flatMap(entreesDe).filter((x) => ['meuble', 'exterieur', 'mobilier', 'mur', 'sol', 'toit', 'ouverture'].includes(x.source) && niveauObjet(cleOffre(x)) === null).map(cleOffre);
    expect(sans).toEqual([]);
  });
  it('le trône est de la haute noblesse, mis de côté : jamais proposé, même au sommet ; qui l’a le garde', () => {
    const roi = au(30);
    expect(niveauObjet('meuble/trone')).toBe(30);
    expect(estOffert(roi, 'meuble/trone')).toEqual({ visible: false, permis: false });
    expect(estOffert(eteint, 'meuble/trone')).toEqual({ visible: true, permis: true });
    const pose = { ...roi, meubles: [...roi.meubles, { id: 'tr', type: 'trone', modele: 0, x: 3, y: 3, angle: 0 }] } as EtatJeu;
    expect(offre(pose, { source: 'meuble', id: 'trone' })).toEqual({ visible: true, permis: false });
    expect(ouvertesAuNiveau(30).map((o) => o.id)).not.toContain('meuble/trone');
  });
  it('« Copier » ne sert pas à copier plus riche que son niveau', () => {
    const avec = (e: EtatJeu): EtatJeu => ({ ...e, meubles: [...e.meubles, { id: 'x1', type: 'baldaquin', modele: 0, x: 3, y: 3, angle: 0 }, { id: 'x2', type: 'souche', modele: 0, x: 6, y: 3, angle: 0 }], exterieurs: [...e.exterieurs, { id: 'x3', type: 'fontaine', modele: 0, x: 12, y: 3, angle: 0 }], traces: [...e.traces, { id: 'x4', type: 'grille_fer', modele: 0, trace: [{ x: 0, y: 20 }, { x: 5, y: 20 }] }] } as EtatJeu);
    const copie = (e: EtatJeu, cible: Cible): boolean => { const t = telephone(avec(e)); t.s.changerOutil('jardin'); t.s.selection.choisir(cible); return contexte(t.s).actions.some((a) => a.id === 'dupliquer'); };
    const cibles: Cible[] = [{ genre: 'meuble', meubleId: 'x1' }, { genre: 'meuble', meubleId: 'x2' }, { genre: 'exterieur', exterieurId: 'x3' }, { genre: 'trace', traceId: 'x4' }];
    expect(cibles.map((c) => copie(au(1), c))).toEqual([false, true, false, false]);
    expect(cibles.map((c) => copie(au(30), c))).toEqual([true, true, true, true]);
    expect(cibles.map((c) => copie(eteint, c))).toEqual([true, true, true, true]);
  });
  it('« Copier » une maison non plus : des murs de pierre attendent le niveau 6', () => {
    const { depart: d } = carteDe(base)!;
    const avec = (e: EtatJeu, mur: string): EtatJeu => { const r = tracerPiece(e, { x: d.x + 24, y: d.y + 12 }, { x: d.x + 29, y: d.y + 16 }, { mur, toit: 'chaume', sol: 'bois' }); if (!r.ok) throw new Error(r.raison); return r.etat; };
    const copie = (e: EtatJeu): boolean => { const t = telephone(e); t.s.changerOutil('batir'); t.s.selection.choisir({ genre: 'maison', maisonId: e.maisons[0]!.id }); return contexte(t.s).actions.some((a) => a.id === 'dupliquer'); };
    expect([copie(avec(au(1), 'bois')), copie(avec(au(5), 'pierre')), copie(avec(au(6), 'pierre')), copie(avec(eteint, 'pierre'))]).toEqual([true, false, true, true]);
  });
});

describe('la loupe, le catalogue et le marchand suivent la même règle', () => {
  it('la loupe ne trouve rien de plus que les tiroirs', () => {
    const t = telephone(au(1));
    const l = aChercher(t.s);
    const vus = new Set(l.flatMap((x) => (x.quoi.quoi === 'entree' ? [cleOffre(x.quoi.e)] : [])));
    expect(vus).toEqual(new Set(TOUTES.flatMap((r) => sortesOffertes(au(1), r).flatMap((s) => versionsOffertes(au(1), s).map(cleOffre)))));
    for (const mot of ['marbre', 'baldaquin', 'fontaine']) expect(chercher(l, mot).filter((x) => x.quoi.quoi === 'entree' && x.quoi.e.id.startsWith(mot)), mot).toEqual([]);
    // Les sections du tiroir ne montrent, elles non plus, que ce qui est permis.
    const cases = t.s.construire.sections().flatMap((s) => s.cases).flatMap((c) => modelesDe(t.s, c.quoi)).flatMap((m) => (m.entree && !m.acquis ? [m.entree] : []));
    for (const e of cases) expect(offre(au(1), e).permis, e.cle).toBe(true);
  });
  it('un plan tout fait trop riche ne se montre pas', () => {
    const plans = (e: EtatJeu) => modelesDe(telephone(e).s, MAISON.quoi).map((m) => m.plan!.id);
    expect(plans(eteint)).toContain('tour_octogonale');
    expect(plans(au(1))).not.toContain('tour_octogonale');
    expect(plans(au(1))).toContain('chaumiere_simple');
  });
  it('le catalogue aussi, sans déranger ses sections', () => {
    const e = au(1);
    const c = tamiser(catalogue, (x) => offre(e, x).visible);
    expect(c.sections.map((s) => s.id)).toEqual(catalogue.sections.map((s) => s.id));
    const ids = c.sections.flatMap(entreesDe).map(cleOffre);
    expect(ids).not.toContain('meuble/baldaquin');
    expect(ids).toContain('meuble/paillasse');
    expect(tamiser(catalogue, () => true).sections).toEqual(catalogue.sections);
  });
  it('le marchand n’apporte que des meubles permis ; éteint, les mêmes qu’avant', () => {
    const riche = (e: EtatJeu): EtatJeu => ({ ...e, simulation: { ...e.simulation!, pieces: 130_000 } });
    const chez = (e: EtatJeu) => meublesDuMarchand(ouvrir(e)).map((x) => x.type);
    // Un domaine riche : dans son vieux choix, il y a bien plus haut qu'un niveau 1.
    expect(chez(riche(eteint)).some((t) => !estOffert(au(1), `meuble/${t}`).permis)).toBe(true);
    expect(chez(riche(eteint))).toHaveLength(3);
    expect(chez(au(1, riche(base))).every((t) => estOffert(au(1), `meuble/${t}`).permis)).toBe(true);
    expect(chez(au(24, riche(base)))).toHaveLength(3);
  });
});

describe('ce que l’on a déjà', () => {
  it('reste visible dans sa carte, sans se racheter, et garde son menu', () => {
    const e = avecMeuble(au(1), 'baldaquin');
    const v = lireSorte(e, sorte('lit')!);
    expect(v.versions.find((x) => x.type === 'baldaquin')).toMatchObject({ acquis: true, dispo: { mot: 'Déjà à toi' } });
    expect(v.meilleur.acquis).toBeUndefined();
    expect(lireMeublePose(e, 'essai')).toMatchObject({ plusRiches: [], tues: true, amelioration: null });
    const t = telephone(e);
    t.s.changerOnglet('meubler');
    const lit = t.s.construire.sections().find((x) => x.id === 'dormir')!.cases.find((c) => c.id === 'lit')!;
    expect(modelesDe(t.s, lit.quoi).find((m) => m.entree!.id === 'baldaquin')!.acquis).toBe(true);
  });
  it('un meuble simple ne propose que ce qui est à portée', () => {
    // Le lit en bois est du niveau 10 : on le voit, et on le pose, à partir du 7.
    expect(lireMeublePose(avecMeuble(au(6), 'lit_planches'), 'essai')).toMatchObject({ plusRiches: [], tues: true });
    const v = lireMeublePose(avecMeuble(au(7), 'lit_planches'), 'essai')!;
    expect(v.plusRiches.map((x) => x.type)).toEqual(['lit_bois']);
    expect(v.tues).toBe(false);
  });
});
