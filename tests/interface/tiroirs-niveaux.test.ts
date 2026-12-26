import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { aChercher, chercher } from '../../src/jeu/interface/chercher';
import { lireMeublePose, lireSorte, ouverture, sortesOffertes, versionsOffertes } from '../../src/jeu/interface/meubler/donnees';
import { avecMeuble } from '../../src/jeu/interface/meubler/exemple';
import { RUBRIQUES, RUBRIQUES_BATIR, RUBRIQUES_JARDIN, prixNeuf, sorte, sortesDe, versionsDe } from '../../src/jeu/interface/meubler/rubriques';
import { allumer } from '../../src/jeu/interface/morceaux';
import { sansCaravane } from '../../src/jeu/interface/royaume/exemple';
import { catalogue } from '../../src/jeu/interface/tiroirs/contenus';
import { cleOffre, niveauDeFiche, offre, tamiser } from '../../src/jeu/interface/tiroirs/offre';
import { entreesDe } from '../../src/catalogue/index';
import { brancherCarte, nouvellePartieCarte } from '../../src/modele';
import { activerNiveaux, commencer, estOffert, niveauDesChoses, niveauObjet, visibleAuNiveau } from '../../src/simulation';
import { NIVEAUX_OBJETS } from '../../src/simulation/donnees/niveaux-objets';
import { HORS_ECHELLE, meublesDuMarchand } from '../../src/simulation/mobilier';
import { ouvrir } from '../../src/simulation/monde';
import { telephone } from './outils';

let eteint: EtatJeu;
let base: EtatJeu;
beforeAll(() => {
  brancherCarte(generateur, climatPour);
  const r = commencer(nouvellePartieCarte({ taille: 'petite', graine: 7 }));
  if (!r.ok) throw new Error(r.raison);
  eteint = allumer(sansCaravane(r.etat), true);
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
      for (const r of TOUTES) for (const s of sortesDe(r)) for (const x of versionsDe(s)) expect(ids.has(cleOffre(x)), `${n} ${cleOffre(x)}`).toBe(!HORS_ECHELLE.includes(x.id) && visibleAuNiveau(cleOffre(x), n));
      for (const x of l) expect([cleOffre(x), offre(e, x).permis]).toEqual([cleOffre(x), true]);
    }
    expect(offertes(au(1)).length).toBeLessThan(offertes(au(13)).length);
  });
  it('chaque fiche des tiroirs a un nom que les règles connaissent, et une seule famille', () => {
    for (const r of TOUTES) for (const s of sortesDe(r)) for (const x of versionsDe(s)) {
      if (HORS_ECHELLE.includes(x.id)) continue;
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

describe('la loupe, le catalogue et le marchand suivent la même règle', () => {
  it('la loupe ne trouve rien de plus que les tiroirs', () => {
    for (const [outil, rubriques] of [['batir', Object.values(RUBRIQUES_BATIR)], ['meubler', RUBRIQUES], ['jardin', RUBRIQUES_JARDIN]] as const) {
      const t = telephone(au(1));
      if (outil === 'batir') t.s.changerOutil('batir'); else t.s.changerOnglet(outil);
      const l = aChercher(t.s);
      const vus = new Set(l.flatMap((x) => (x.quoi.quoi === 'entree' ? [cleOffre(x.quoi.e)] : [])));
      expect(vus).toEqual(new Set(rubriques.flatMap((r) => sortesOffertes(au(1), r).flatMap((s) => versionsOffertes(au(1), s).map(cleOffre)))));
      expect(chercher(l, { batir: 'marbre', meubler: 'baldaquin', jardin: 'fontaine' }[outil])).toEqual([]);
    }
  });
  it('un plan tout fait trop riche ne se montre pas', () => {
    const plans = (e: EtatJeu) => { const t = telephone(e); t.s.changerOutil('batir'); return aChercher(t.s).flatMap((x) => (x.quoi.quoi === 'plan' ? [x.quoi.plan.id] : [])); };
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
    expect(chercher(aChercher(t.s), 'baldaquin').map((x) => x.quoi.quoi)).toEqual(['sorte']);
  });
  it('un meuble simple ne propose que ce qui est à portée', () => {
    const v = lireMeublePose(avecMeuble(au(1), 'lit_planches'), 'essai')!;
    expect(v.plusRiches.map((x) => x.type)).toEqual(['lit_bois']);
    expect(v.tues).toBe(false);
  });
});
