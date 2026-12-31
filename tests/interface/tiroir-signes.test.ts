import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { IdRessource } from '../../src/donnees/ressources';
import { avecSim } from '../../src/jeu/banc/ferme';
import type { EtatJeu } from '../../src/jeu/contrat';
import { creerExemple } from '../../src/jeu/interface/meubler/exemple';
import { type Modele, type Signe, detailDe, modelesDe, signeDe, vignettesDe } from '../../src/jeu/interface/construire/modeles';
import { devisObjet } from '../../src/jeu/interface/devis';
import { peupler } from '../../src/jeu/interface/morceaux';
import { niveauDeCle, niveauDeFiche } from '../../src/jeu/interface/tiroirs/offre';
import * as M from '../../src/modele';
import { telephone } from './outils';

/** « Mettre le niveau du bien, et un point de couleur : vert nous avons tout, rouge il manque. » */
beforeAll(() => M.brancherCarte(generateur, climatPour));
function avec(contenu: Partial<Record<IdRessource, number>>, niveau = 6): EtatJeu {
  const e = peupler(M.nouvellePartieCarte({ taille: 'petite', graine: 7 }));
  const s = e.simulation!;
  return avecSim(e, { richesse: { ...s.richesse!, niveau, rang: Math.ceil(niveau / 5) }, stocks: s.stocks.map((x, i) => ({ ...x, contenu: i ? {} : contenu })) });
}
interface Ligne { m: Modele; signe: Signe; d: ReturnType<typeof detailDe> }
function lignes(e: EtatJeu): Ligne[] {
  const { s } = telephone(e);
  return s.construire.sections().flatMap((x) => x.cases).flatMap((c) => modelesDe(s, c.quoi).map((m) => { const d = detailDe(s, c.quoi, m); return { m, d, signe: signeDe(e, m, d) }; }));
}
const ligne = (e: EtatJeu, cle: string): Ligne => lignes(e).find((x) => x.m.cle === cle)!;

describe('au bout de chaque ligne : le niveau, et a-t-on de quoi ?', () => {
  it('le panier : rouge sans osier, jaune avec un peu, vert avec tout ; son niveau ne bouge pas', () => {
    const vu = [0, 1, 40].map((osier) => ligne(avec({ osier }), 'meuble/panier'));
    expect(vu.map((x) => x.signe.point)).toEqual(['rien', 'partie', 'tout']);
    expect(new Set(vu.map((x) => x.signe.mot))).toEqual(new Set(['Niv.\u00a02']));
    expect(vu[0]!.signe.dit).toMatch(/^niveau 2, il manque \d+ .*osier/);
    expect(vu[1]!.signe.dit).toMatch(/une partie, il manque encore/);
    expect(vu[2]!.signe.dit).toBe('niveau 2, tu as tout');
  });
  it('dans toutes les sections, le point dit la même chose que le bas du tiroir, qui dit tout ce qui manque', () => {
    for (const e of [avec({}), avec({ bois: 3, osier: 2, paille: 5, pierre: 1 }, 12), avec({ bois: 900, planches: 900, clous: 900, pierre: 900, paille: 900, graines_plants: 90 }, 20)]) {
      const l = lignes(e);
      expect(l.length).toBeGreaterThan(60);
      for (const { m, signe, d } of l) {
        if (!signe.point) { expect(m.dispo.la, m.cle).toBe(true); continue; }
        const manquent = d.lignes.filter((x) => x.manque);
        if (signe.point === 'tout') expect([m.cle, manquent.length, d.note]).toEqual([m.cle, 0, undefined]);
        if (signe.point === 'rien') expect(d.note || manquent.some((x) => x.la <= 0), m.cle).toBeTruthy();
        if (signe.point === 'partie' && !m.culture) expect([m.cle, manquent.length > 0, manquent.every((x) => x.la > 0)]).toEqual([m.cle, true, true]);
        // Le métier, la découverte, le pays : la phrase entière est en bas.
        if (m.dispo.raison) expect(d.note, m.cle).toBeTruthy();
        // Le compte de la caravane aussi.
        if (m.dispo.texte.startsWith('Dans ta caravane')) expect(d.temps, m.cle).toBe(m.dispo.texte);
      }
    }
  });
  it('le niveau est celui des règles ; sans niveau, le mot reste', () => {
    for (const { m, signe } of lignes(avec({ bois: 9 }, 12))) {
      const n = m.dispo.la || m.perso ? null : m.entree ? niveauDeFiche(m.entree) : niveauDeCle(m.plan ? `structure/${m.plan.id}` : m.cle);
      expect([m.cle, signe.mot]).toEqual([m.cle, n !== null ? `Niv.\u00a0${n}` : m.plan ? '' : m.dispo.mot]);
    }
  });
  it('un champ sans graines n’est pas vert, et le bas dit pourquoi', () => {
    const sans = ligne(avec({}), 'culture/legumes');
    expect([sans.signe.point, sans.d.note]).toEqual(['rien', expect.stringMatching(/ j.*Il te manque des graines$/)]);
    expect(ligne(avec({ graines_plants: 30 }), 'culture/legumes').signe.point).toBe('tout');
  });
  it('en Atelier tout est là : que du vert', () => {
    for (const { m, signe } of lignes(creerExemple('atelier'))) expect([m.cle, signe.point]).toEqual([m.cle, 'tout']);
  });
});

describe('les vignettes d’un modèle', () => {
  it('un meuble commence par son dessin de base, « Varié » en dernier ; dehors, « Varié » d’abord ; ce que l’on change ne varie pas', () => {
    const l = lignes(avec({}, 30)).map((x) => x.m);
    const panier = l.find((m) => m.cle === 'meuble/panier')!;
    expect(vignettesDe(panier)).toEqual([0, 1, 2, null]);
    expect(vignettesDe(panier, true)).toEqual([0, 1, 2]);
    for (const m of l.filter((x) => x.looks.length > 1)) expect([m.cle, vignettesDe(m)[0]]).toEqual([m.cle, m.entree!.source === 'meuble' ? 0 : null]);
  });
  it.each([0, 2, null])('la vignette %s : le prix lu est le prix pris, et Annuler puis Refaire rendent la même', (look) => {
    const t = telephone(avec({ osier: 40 }));
    const { s } = t;
    const c = s.construire.sections().flatMap((x) => x.cases).find((x) => x.id === 'coffre')!;
    const panier = modelesDe(s, c.quoi).find((m) => m.cle === 'meuble/panier')!;
    const lu = detailDe(s, c.quoi, panier).lignes.map((x) => [x.ressource, x.voulu]);
    s.ouvrirCase(c);
    t.choisir('meuble/panier', look);
    const { x, y } = s.partie.etat.simulation!.caravane!;
    t.batir(x + 4, y + 4);
    const pose = s.partie.etat.meubles.at(-1)!;
    expect([pose.type, pose.modele]).toEqual(['panier', look ?? 0]);
    const pris = (): unknown => devisObjet(s.partie.etat, 'meuble', 'panier', pose.id)!.lignes.map((l) => [l.ressource, l.voulu]);
    expect(pris()).toEqual(lu);
    s.annuler();
    expect(s.partie.etat.meubles.some((m) => m.id === pose.id)).toBe(false);
    s.refaire();
    expect(s.partie.etat.meubles.find((m) => m.id === pose.id)).toMatchObject({ modele: look ?? 0 });
    expect(pris()).toEqual(lu);
  });
});
