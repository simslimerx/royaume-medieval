import { describe, expect, it } from 'vitest';
import type { IdRessource } from '../../src/donnees/ressources';
import { RESSOURCES } from '../../src/donnees/ressources';
import { MEUBLES } from '../../src/donnees/meubles';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { accepte, capaciteDe } from '../../src/simulation/stocks';
import { CUISINIER, FEUX, RECETTES_CUISINE as R } from '../../src/simulation/donnees/cuisine';
import { AU_FRAIS, RANGEMENT } from '../../src/simulation/donnees/rangement';
import { NOURRITURE } from '../../src/simulation/donnees/ressources';
import { lireSimulation } from '../../src/simulation/sauvegarde';
import { nouvellePersonne } from '../../src/simulation/gens';
import { avec, brancher, jours, nouvelle, ok, phrases, pret, rect, refus } from './joueur';
import { tracerPiece } from '../modele/outils';
import { verifierComptes } from './verifier';

brancher();
S.lecturesSeveres(true);

type Vivres = Partial<Record<IdRessource, number>>;
/** Une maison finie avec ce feu, ses gens, et ces vivres dans le sac du départ ou dans ce meuble. */
function maison(feu: string, vivres: Vivres, { seuls = 1, especes = {}, meuble, terre }: { seuls?: number; especes?: Partial<Record<S.IdCulture, number>>; meuble?: string; terre?: Vivres } = {}): EtatJeu {
  const { e: e0, d } = avec();
  let e = ok(tracerPiece(e0, { x: d.x + 16, y: d.y + 14 }, { x: d.x + 24, y: d.y + 20 })).etat;
  e = ok(M.poserOuvertureAuPoint(e, 'porte', { x: d.x + 20, y: d.y + 20 }, 1, undefined, 'porte_planches')).etat;
  e = ok(M.poserMeuble(e, { type: feu, point: { x: d.x + 18, y: d.y + 15.2 }, angle: 0 })).etat;
  if (meuble) e = ok(M.poserMeuble(e, { type: meuble, point: { x: d.x + 22.5, y: d.y + 15.2 }, angle: 0 })).etat;
  e = ok(S.activerCultures(pret(e))).etat;
  const s = e.simulation!;
  const gens = Array.from({ length: seuls - 1 }, (_, i) => ({ ...nouvellePersonne({ id: `journalier-${900 + i}`, nom: ['Aubin', 'Colas', 'Perrin'][i]!, statut: 'solde', vocation: 'paysan', metiers: { paysan: 1 }, x: d.x + 20 + i, y: d.y + 23 }) }));
  const total = { ...vivres };
  const depart: Vivres = { outils: 3, bois: 30, ...(meuble ? {} : total) };
  const range = (type: string): boolean => type === meuble;
  const stocks = s.stocks.map((x) => (x.genre === 'foyer' ? { ...x, contenu: { bois: 8 } } : x.baluchon ? { ...x, x: d.x + 20, y: d.y + 22, contenu: depart } : range(e.meubles.find((f) => f.id === x.objetId)?.type ?? '') ? { ...x, contenu: total } : x));
  if (terre) stocks.push({ id: 'sol-800', genre: 'sol', x: d.x + 30, y: d.y + 22, contenu: terre });
  const tout: Record<string, number> = {};
  for (const x of stocks) for (const [r, q] of Object.entries(x.contenu)) tout[r] = (tout[r] ?? 0) + q!;
  const vu = { ble: tout['ble'] ?? 0, legumes: tout['legumes'] ?? 0 };
  return { ...e, horloge: { ...e.horloge, heure: 10 }, simulation: { ...s, numero: 1000, personnes: [{ ...s.personnes[0]!, x: d.x + 20, y: d.y + 17 }, ...gens], stocks, bilan: { ...s.bilan, depart: tout }, cuisine: { ...s.cuisine!, garde: especes, vu } } };
}
const affamer = (e: EtatJeu, faim = 0.33): EtatJeu => ({ ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((p) => ({ ...p, besoins: { ...p.besoins, faim } })) } });
const cuisiner = (e: EtatJeu, d: { recette?: S.IdRecette; tous?: boolean } = {}, qui: string = S.ID_JOUEUR) => S.ordonner(e, qui, { genre: 'cuisiner', ...d }, { file: false });
const recette = (e: EtatJeu, id: S.IdRecette, qui?: string) => S.recettes(e, qui).find((r) => r.id === id)!;
const nommer = (e: EtatJeu, habilete: number, id = 'journalier-900'): EtatJeu => { const r = ok(S.nommerCuisinier(e, id)).etat; return { ...r, simulation: { ...r.simulation!, cuisine: { ...r.simulation!.cuisine!, cuisiniers: { [id]: habilete } } } }; };

describe('les recettes', () => {
  it('cinq paliers, des ingrédients qui existent, des parts qui font un, et un feu connu', () => {
    for (const [id, r] of Object.entries(R)) {
      if (id === 'cru') continue;
      const parts = r.ingredients.reduce((s, l) => s + ('part' in l ? (l.part ?? 0) : 0), 0);
      expect(parts, id).toBeCloseTo(1);
      expect(r.palier).toBeGreaterThanOrEqual(2);
    }
    expect(new Set(Object.values(R).map((r) => r.palier)).size).toBe(5);
    const feux = Object.values(MEUBLES).filter((f) => f.categorie === 'cuisson').map((f) => f.id);
    expect(Object.keys(FEUX).sort()).toEqual(feux.sort());
    // Les atouts montent avec le palier.
    for (const p of [3, 4, 5] as const) for (const k of ['heures', 'ouvrage', 'endurance', 'sante'] as const) expect(S.PALIERS[p].atouts[k]).toBeGreaterThanOrEqual(S.PALIERS[(p - 1) as S.Palier].atouts[k]);
  });
  it('chaque refus se dit en une phrase', () => {
    const e = maison('foyer', { legumes: 20 });
    expect(recette(e, 'soupe')).toMatchObject({ possible: true, palier: 2 });
    expect(recette(e, 'bouillie').raison).toMatch(/^Il manque du grain près du feu/);
    expect(recette(e, 'pain_blanc').raison).toMatch(/four à pain/);
    expect(recette(e, 'ragout')).toMatchObject({ plusTard: true, possible: false });
    for (const r of S.recettes(e)) if (!r.possible) expect(r.raison, r.id).toMatch(/^[A-ZÀ-Ü].*\.$/);
    expect(refus(cuisiner(e, { recette: 'festin' }))).toMatch(/cuisinier/);
    const s = e.simulation!;
    expect(refus(cuisiner({ ...e, simulation: { ...s, stocks: s.stocks.map((x) => (x.genre === 'foyer' ? { ...x, contenu: {} } : x)) } }, {}))).toMatch(/bois/);
    expect(recette(maison('four_pain', { ble: 20 }), 'pain_blanc').possible).toBe(true);
    // Le seigle n'est pas du blé.
    expect(recette(maison('four_pain', { ble: 20 }, { especes: { seigle: 20 } }), 'pain_blanc').possible).toBe(false);
  });
});

describe('manger', () => {
  it('seul, il se fait sa soupe lui-même ; elle réchauffe quatre heures', () => {
    let e = affamer(maison('foyer', { legumes: 20 }));
    e = { ...e, horloge: { ...e.horloge, heure: 12 } };
    e = S.avancer(e, 1.5);
    const r = S.repasDe(e, S.ID_JOUEUR)!;
    expect(r).toMatchObject({ recette: 'soupe', palier: 2, atouts: ['Froid −25 %'] });
    expect(r.reste).toBeGreaterThan(2);
    expect(S.repasDe(S.avancer(e, 4.5), S.ID_JOUEUR)?.atouts ?? []).toEqual([]);
    verifierComptes(e);
  });
  it('« Faire à manger pour tous » : il cuisine, le plat attend près du feu, et l’on vient y manger', () => {
    let e = affamer(maison('foyer', { legumes: 30 }, { seuls: 3 }), 0.1);
    expect(S.cuisineDuJour(e)!.menu!.recette).toBe('soupe');
    e = ok(cuisiner(e, { tous: true })).etat;
    let plat = 0; let feu = false;
    const manges = new Set<string>();
    for (let i = 0; i < 40; i++) {
      e = S.avancer(e, 0.1);
      const c = S.cuisineDuJour(e)!;
      if (c.enCours[0]?.avancement) feu ||= S.feux(e)[0]!.etat === 'allume' && S.gens(e)[0]!.dessin.pose === 'cuisiner';
      if (!plat && c.plats.length) e = affamer(e, 0.5);
      plat = Math.max(plat, c.plats[0]?.rations ?? 0);
      for (const p of e.simulation!.personnes) if (p.activite.de?.startsWith('plat-') && p.activite.etape === 'faire') manges.add(p.id);
      verifierComptes(e);
    }
    expect(feu).toBe(true);
    expect(plat).toBeGreaterThan(2);
    expect(manges.size).toBeGreaterThanOrEqual(2);
    expect(lireSimulation(JSON.parse(JSON.stringify(e.simulation)))).toEqual(e.simulation);
  });
});

describe('le cuisinier', () => {
  it('se met de lui-même au fourneau, tire plus de rations et progresse ; son plat va selon son habileté', { timeout: 60_000 }, () => {
    const vivres = { legumes: 60, ble: 30, viande: 6 };
    const especes = { choux: 20, pois: 10, oignons: 10, herbes: 5 };
    const e0 = maison('four_pain', vivres, { seuls: 3, especes });
    expect(refus(S.nommerCuisinier(e0, S.ID_JOUEUR))).toMatch(/toi-même/);
    const apprenti = nommer(e0, CUISINIER.depart);
    expect(S.gens(apprenti).find((g) => g.id === 'journalier-900')!.metier).toBe('Cuisinier');
    expect(S.cuisineDuJour(apprenti)!.menu!.palier).toBe(3);
    expect(recette(apprenti, 'tourte', 'journalier-900').raison).toMatch(/pas encore assez habile/);
    const habile = nommer(e0, 0.8);
    expect(S.cuisineDuJour(habile)!.menu).toMatchObject({ recette: 'tourte', palier: 4 });
    let e = habile;
    let servi = 0;
    for (let i = 0; i < 40 && !servi; i++) { e = S.avancer(e, 0.25); servi = S.cuisineDuJour(e)!.plats[0]?.rations ?? 0; }
    expect(servi).toBeGreaterThan(2);
    expect(S.cuisineDuJour(e)!.cuisiniers[0]!.habilete).toBeGreaterThan(0.8);
    e = S.avancer(affamer(e, 0.5), 1.5);
    expect(e.simulation!.personnes.some((p) => S.repasDe(e, p.id)?.atouts.includes('Ouvrage +6 %'))).toBe(true);
    verifierComptes(e);
  });
  it('avec les mêmes légumes, on mange plus longtemps chez un cuisinier', { timeout: 60_000 }, () => {
    const reste = (e: EtatJeu): number => S.joursDeNourriture(jours(e, 4));
    const e = maison('foyer', { legumes: 60 }, { seuls: 3 });
    expect(reste(nommer(e, 0.6))).toBeGreaterThan(reste(e) + 0.4);
  });
});

describe('ranger, c’est garder', () => {
  it('la table dit vrai : chaque meuble conseillé accepte la denrée, et mieux rangé, on garde plus longtemps', () => {
    const table = S.tableRangement();
    for (const r of Object.keys(NOURRITURE)) expect(table.some((l) => l.ressource === r), r).toBe(true);
    for (const c of S.ORDRE_CULTURES) for (const r of Object.keys(S.TOUTES_CULTURES[c].recolte)) expect(RANGEMENT[r as IdRessource], `${c} : ${r}`).toBeDefined();
    for (const l of table) {
      expect(l.meubles.length, l.nom).toBeGreaterThan(0);
      for (const m of l.meubles) expect(accepte(capaciteDe(m.type)!, l.ressource), `${m.type} ${l.nom}`).toBe(true);
      const d = l.durees;
      expect(d.dehors.jours).toBeLessThan(d.abri.jours);
      expect(d.abri.jours).toBeLessThanOrEqual(d.meuble.jours);
      expect(d.meuble.jours).toBeLessThanOrEqual(d.frais.jours);
      expect(l.id in RESSOURCES || l.id in S.TOUTES_CULTURES).toBe(true);
    }
    expect(AU_FRAIS.every((t) => t in MEUBLES)).toBe(true);
  });
  it('par terre on perd, dans une caisse presque rien, dans le sac du départ rien du tout', { timeout: 60_000 }, () => {
    const perdu = (e: EtatJeu): number => {
      let x = { ...e, simulation: { ...e.simulation!, importances: { ranger: 0 as const } } };
      x = jours(x, 3) as typeof x;
      verifierComptes(x);
      return x.simulation.bilan.perdu.legumes ?? 0;
    };
    const [terre, caisse, sac] = [perdu(maison('foyer', {}, { terre: { legumes: 20 } })), perdu(maison('foyer', { legumes: 20 }, { meuble: 'caisse' })), perdu(maison('foyer', { legumes: 20 }))];
    expect(terre).toBeGreaterThan(1.5);
    expect(caisse).toBeGreaterThan(0);
    expect(caisse).toBeLessThan(terre / 3);
    expect(sac).toBe(0);
  });
  it('seul, avec le sac et la caravane, rien ne réclame de meuble ; un gros tas qui se perd se dit doucement, avec quoi fabriquer', () => {
    expect(phrases(maison('foyer', { legumes: 20 })).join(' ')).not.toMatch(/fabrique|se perd/);
    const e = maison('foyer', {}, { terre: { legumes: 45 } });
    const plein = { ...e, simulation: { ...e.simulation!, stocks: e.simulation!.stocks.map((s) => (s.baluchon ? { ...s, contenu: { ...s.contenu, pain: 40 } } : s)) } };
    const a = S.alertes(plein).find((x) => x.id === 'ranger')!;
    expect(a).toMatchObject({ niveau: 'info', phrase: 'Les légumes se perdent un peu, par terre : fabrique une caisse, pour garder cela 2 ans.' });
    expect(S.seGate(plein)[0]).toMatchObject({ ressource: 'legumes', conseil: { type: 'caisse' } });
    expect(S.alertes(plein).some((x) => x.id.startsWith('travail:g:'))).toBe(false);
  });
  it('les gens rangent d’eux-mêmes, et l’écran voit chaque meuble se remplir par huitièmes', { timeout: 60_000 }, () => {
    let e = maison('foyer', {}, { meuble: 'caisse', terre: { legumes: 9 } });
    const caisse = e.meubles.find((f) => f.type === 'caisse')!.id;
    // Le sac est plein : il reste la caisse.
    e = { ...e, simulation: { ...e.simulation!, stocks: e.simulation!.stocks.map((s) => (s.baluchon ? { ...s, contenu: { ...s.contenu, pain: 40 } } : s)) } };
    expect(S.reserveDe(e, caisse)).toMatchObject({ plein: 0, occupe: 0 });
    e = S.avancer(e, 6);
    const v = S.reserveDe(e, caisse)!;
    expect(v.occupe).toBeGreaterThan(5);
    expect(v.plein * 8).toBe(Math.round(v.plein * 8));
    expect(v).toMatchObject({ principale: 'legumes', lieu: 'meuble', nom: 'Caisse de bois' });
    expect(v.contenu[0]!.garde).toBe('2 ans');
    expect(S.ouEstRangee(e, 'legumes')[0]!.objetId).toBe(caisse);
    expect(S.reserves(e).map((l) => l.nom)).toContain('Chez toi');
  });
  it('dans l’Atelier ou réglage éteint, rien ne plante', () => {
    for (const e of [M.etatInitial(), nouvelle(1)]) for (const f of [S.reserves, S.seGate, S.cultures, S.recettes, S.cuisineDuJour, S.secheresse, S.cultureConseillee] as ((x: EtatJeu) => unknown)[]) expect(() => f(e)).not.toThrow();
    expect(S.seGate(nouvelle(1))).toEqual([]);
    void rect;
  });
});
