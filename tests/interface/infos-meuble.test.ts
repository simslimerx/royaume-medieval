import { beforeAll, describe, expect, it } from 'vitest';
import { MEUBLES } from '../../src/donnees/meubles';
import { MOBILIER } from '../../src/donnees/mobilier';
import type { EtatJeu } from '../../src/jeu/contrat';
import { creerExemple } from '../../src/jeu/interface/meubler/exemple';
import { type LectureMeuble, lireMeuble, ressourceConnue, ressourcesDe } from '../../src/jeu/interface/meubler/lecture';
import { RUBRIQUES, RUBRIQUES_JARDIN, entreeDehors, entreeMeuble, sortesDe, versionsDe } from '../../src/jeu/interface/meubler/rubriques';
import { allumer } from '../../src/jeu/interface/morceaux';
import { coutCourt, devisObjet } from '../../src/jeu/interface/devis';
import { lireVersion } from '../../src/jeu/interface/meubler/donnees';
import { usageDe } from '../../src/jeu/interface/utilite';

/** Le petit « i » d'un meuble : ce qu'il fait, ce qu'on y range, ce qu'il coûte. */
let nu: EtatJeu;
let plein: EtatJeu;
let sommet: EtatJeu;
const atelier = creerExemple('atelier');
const au = (e: EtatJeu, niveau: number): EtatJeu => ({ ...e, simulation: { ...e.simulation!, richesse: { ...e.simulation!.richesse!, niveau, rang: Math.ceil(niveau / 5) } } });
beforeAll(() => {
  nu = creerExemple('installe');
  plein = allumer(nu, true);
  sommet = au(plein, 30);
});
const meuble = (id: string, e = sommet): LectureMeuble => lireMeuble(e, entreeMeuble(id)!);
const dehors = (id: string, e = sommet): LectureMeuble => lireMeuble(e, entreeDehors(id)!);
const toutes = () => [...RUBRIQUES, ...RUBRIQUES_JARDIN].flatMap((r) => sortesDe(r).flatMap((s) => versionsDe(s)));

describe('le petit « i » d’un meuble', () => {
  it('chaque fiche des tiroirs dit son usage, ce qu’on y range et ce qu’elle coûte, en phrases entières', () => {
    for (const e of [atelier, nu, sommet]) for (const x of toutes()) {
      const l = lireMeuble(e, x);
      for (const t of [l.usage, ...l.effets, ...l.prix.phrases]) expect(t, x.id).toMatch(/^[A-ZÀ-Ü0-9].*\.$/s);
      expect(l.rangement.phrase || l.rangement.lignes.length, x.id).toBeTruthy();
      expect(l.prix.phrases.length, x.id).toBeGreaterThan(0);
      expect(JSON.stringify(l), x.id).not.toMatch(/undefined|NaN|Infinity/);
    }
  });
  it('range : la quantité de la fiche, et chaque ressource acceptée', () => {
    expect(meuble('ratelier_outils').rangement).toEqual({ phrase: '', lignes: [{ ressource: 'outils', texte: '12 outils' }] });
    const g = meuble('garde_manger').rangement;
    expect(g.phrase).toBe('40 en tout, au choix ou mélangés :');
    expect(g.lignes.map((x) => x.ressource)).toEqual(expect.arrayContaining(['poisson', 'oeufs', 'pain', 'miel']));
    expect(dehors('meule_foin').rangement.lignes.map((x) => x.texte)).toEqual(['bottes de fourrage', 'bottes de paille']);
    expect(meuble('coffre').rangement).toMatchObject({ phrase: '24 en tout, au choix ou mélangés :', lignes: expect.arrayContaining([{ ressource: 'tissu', texte: 'coupons de tissu' }]) });
    for (const id of ['lit_bois', 'chaise']) expect(meuble(id).rangement).toEqual({ phrase: 'On n’y range rien.', lignes: [] });
  });
  it('un coffre à trésor annonce ses pièces, et de qui il les garde', () => {
    expect(meuble('bourse_cuir').rangement).toMatchObject({ phrase: 'Garde 150 pièces à l’abri, sans rien à y porter.', lignes: [] });
    expect(meuble('bourse_cuir').effets.join(' ')).toMatch(/prêteur/);
  });
  it('un feu garde ses bûches, chauffe et cuit ; un four cuit plus de plats qu’un foyer', () => {
    expect(meuble('foyer').rangement.lignes).toEqual([{ ressource: 'bois', texte: '8 bûches' }]);
    expect(meuble('foyer').effets.join(' ')).toMatch(/Chauffe la maison.*On y cuit/);
    expect(meuble('foyer').effets.join(' ')).not.toMatch(/tourte|festin/);
    expect(meuble('four_pain').effets.join(' ')).toMatch(/tourte/);
    expect(meuble('cheminee_calcaire').effets.join(' ')).toMatch(/25 % mieux/);
  });
  it('un lit repose, un évier fait gagner du temps, une lampe éclaire, un saloir garde plus longtemps', () => {
    // Chaque lit dit son chiffre, et la ligne d'après dit le même.
    expect(['paillasse', 'lit_planches', 'lit_bois', 'baldaquin_dore'].map((id) => /récupère (\d+) %/.exec(meuble(id).effets[0]!)![1])).toEqual(['23', '23', '28', '43']);
    expect(meuble('paillasse').effets.join(' ')).not.toMatch(/moins vite/);
    expect(meuble('lit_bois').effets.join(' ')).toMatch(/4 % plus vite que dans un lit de planches/);
    expect(meuble('evier_gres').effets.join(' ')).toMatch(/10 % plus vite, à 5 m/);
    expect(meuble('bougie').effets).toContain('Éclaire la nuit, à 1,8 m autour.');
    expect(meuble('saloir').effets).toContain('Viande : se garde 2 ans, au lieu de 5 jours par terre dehors.');
    expect(meuble('gueridon_marbre').effets.join(' ')).not.toMatch(/pose/);
  });
  it('un atelier dit ce qu’il demande et ce qu’il donne, et où le poser, une seule fois', () => {
    const l = dehors('cuve_tanneur');
    expect(l.effets[0]).toBe('2 bûches et 4 peaux : jusqu’à 4 pièces de cuir.'.replace('2 bûches et 4 peaux', '4 peaux et 2 bûches'));
    expect(l.effets.join(' ')).toMatch(/40 m au plus d’un puits/);
    expect(l.usage).not.toMatch(/À poser/);
  });
  it('coûte ce que dit le devis, et dit qui le fait', () => {
    const l = meuble('table_ciree', nu);
    const d = devisObjet(nu, 'meuble', 'table_ciree')!;
    expect(l.prix.lignes.map((x) => [x.ressource, x.manque])).toEqual(d.lignes.map((x) => [x.ressource, x.manque > 0]));
    expect(l.prix.raison).toMatch(/^Il faut un menuisier/);
    expect(l.prix.phrases.join(' ')).not.toMatch(/menuisier/);
    expect(meuble('foyer', nu).prix.phrases[0]).toMatch(/^Tu peux le faire toi-même\./);
    expect(meuble('foyer', atelier).prix).toEqual({ lignes: [], phrases: ['Gratuit ici : tu le poses tout de suite.'] });
  });
  it('un rang de vigne n’est jamais « gratuit » : son prix au mètre, partout ; une haie le reste', () => {
    const [vigne, haie] = [entreeDehors('rang_vigne')!, entreeDehors('haie')!];
    expect(sommet.simulation!.ouvrages).toBeUndefined();
    const l = dehors('rang_vigne');
    expect(l.prix.phrases[0]).toBe('Pour un mètre.');
    expect(l.prix.lignes.map((x) => x.texte)).toEqual(['2 lots de graines et plants', '1 bûche']);
    expect(l.usage).toMatch(/hiver entier/);
    expect(coutCourt(vigne, sommet)).toMatch(/^2 graines.*, 1 bois le mètre$/);
    expect(lireVersion(sommet, vigne).dispo.mot).not.toBe('Gratuit');
    expect(coutCourt(haie, sommet)).toBe('Gratuit');
    expect(lireVersion(sommet, haie).dispo.mot).toBe('Gratuit');
  });
  it('ne nomme rien de caché : ni le minerai sans les fours, ni ce qui est trop au-dessus du joueur', () => {
    expect(ressourcesDe(nu, 'tas_pierres')).not.toContain('minerai_fer');
    expect(ressourcesDe(sommet, 'tas_pierres')).toContain('minerai_fer');
    const debut = au(plein, 1);
    for (const r of ['diamant', 'diamant_brut', 'minerai_or', 'marbre'] as const) expect(ressourceConnue(debut, r), r).toBe(false);
    expect(ressourceConnue(debut, 'bois')).toBe(true);
    for (const x of toutes()) {
      const l = lireMeuble(debut, x);
      expect(JSON.stringify(l), x.id).not.toMatch(/mithril|runite/i);
      for (const r of l.rangement.lignes) expect(ressourceConnue(debut, r.ressource), `${x.id} ${r.ressource}`).toBe(true);
    }
  });
  it('chaque meuble et chaque objet du dehors a sa phrase d’usage', () => {
    for (const id of Object.keys(MEUBLES)) expect(usageDe(id).length, id).toBeGreaterThan(5);
    for (const id of Object.keys(MOBILIER)) expect(usageDe(id, true).length, id).toBeGreaterThan(5);
  });
});
