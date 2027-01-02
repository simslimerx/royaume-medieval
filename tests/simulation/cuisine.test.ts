import { sorteRiche } from '../../src/donnees/richesses-meubles';
import { MOBILIER } from '../../src/donnees/mobilier';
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
    const feux = Object.values(MEUBLES).filter((f) => f.categorie === 'cuisson' && sorteRiche(f.id)?.famille !== 'poele').map((f) => f.id); // Un poêle chauffe, on n’y cuit rien.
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
    expect(refus(cuisiner({ ...e, simulation: { ...s, stocks: s.stocks.map((x) => ({ ...x, contenu: x.genre === 'foyer' ? {} : { legumes: 20 } })) } }, {}))).toMatch(/bois/);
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
  it('la marche jusqu’au feu compte : au loin, le pain d’à côté plutôt que la farine un pas plus près ; près du feu, la farine', () => {
    const base = maison('foyer', {});
    const feu = base.simulation!.stocks.find((s) => s.genre === 'foyer')!;
    /** Il a faim à `loin` mètres du feu ; la farine est à 2 m de lui vers le feu, le pain à 3 m de l'autre côté. Ce qu'il choisit. */
    const choix = (loin: number): S.Personne['activite'] => {
      const y = feu.y + loin;
      const tas = (id: string, dy: number, contenu: Vivres): S.Stock => ({ id, genre: 'sol', x: feu.x, y: y + dy, contenu });
      const s = base.simulation!;
      let e: EtatJeu = affamer({ ...base, simulation: { ...s, stocks: [...s.stocks, tas('sol-801', -2, { farine: 6 }), tas('sol-802', 3, { pain: 6 })], personnes: s.personnes.map((p) => ({ ...p, x: feu.x, y })) } }, 0.8);
      for (let i = 0; i < 10; i++) { e = S.avancer(e, 1 / 60); const a = e.simulation!.personnes[0]!.activite; if (a.genre === 'manger') return a; }
      throw new Error('il ne mange pas');
    };
    expect(choix(25)).toMatchObject({ de: 'sol-802' });
    expect(choix(25).vers).toBeUndefined();
    // La règle d'avant reste vraie quand le feu est sur place : la farine se cuit.
    expect(choix(2.5)).toMatchObject({ de: 'sol-801', vers: feu.id });
  });
  it('un meilleur choix ne reporte pas le repas : la farine à deux pas dit quand manger, même s’il choisit le pain plus loin', () => {
    const base = maison('foyer', {});
    const feu = base.simulation!.stocks.find((s) => s.genre === 'foyer')!;
    const s = base.simulation!;
    const y = feu.y + 30;
    const tas = (id: string, dy: number, contenu: Vivres): S.Stock => ({ id, genre: 'sol', x: feu.x, y: y + dy, contenu });
    // Midi, une petite faim : assez pour un repas à deux mètres, pas pour un repas à vingt.
    let e: EtatJeu = affamer({ ...base, horloge: { ...base.horloge, heure: 12.2 }, simulation: { ...s, stocks: [...s.stocks, tas('sol-801', -2, { farine: 6 }), tas('sol-802', 20, { pain: 6 })], personnes: s.personnes.map((p) => ({ ...p, x: feu.x, y })) } }, 0.16);
    e = S.avancer(e, 2 / 60);
    expect(e.simulation!.personnes[0]!.activite).toMatchObject({ genre: 'manger', de: 'sol-802' });
  });
  it('le feu vide, mais du bois en réserve : on le dit possible, et il va chercher une brassée avant de cuisiner', () => {
    const e0 = maison('foyer', { legumes: 30 }, { seuls: 2 });
    const sansBois = (ou: 'feu' | 'partout'): EtatJeu => ({ ...e0, simulation: { ...e0.simulation!, stocks: e0.simulation!.stocks.map((s) => { const { bois: _b, ...reste } = s.contenu; return s.genre === 'foyer' || ou === 'partout' ? { ...s, contenu: reste } : s; }) } });
    expect(S.cuisineDuJour(sansBois('partout'))!.raison).toMatch(/plus de bois, ni au feu ni dans les réserves/);
    let e = sansBois('feu');
    expect(S.cuisineDuJour(e)!.raison).toBeUndefined();
    e = ok(cuisiner(e, { tous: true })).etat;
    e = S.avancer(e, 0.3);
    expect(e.simulation!.personnes[0]!.activite.genre).toBe('porter');
    let servi = false;
    for (let i = 0; i < 30 && !servi; i++) { e = S.avancer(e, 0.2); servi = S.cuisineDuJour(e)!.plats.length > 0; }
    expect(servi).toBe(true);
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
  it('on peut lui imposer un plat ; s’il manque de quoi, il fait autre chose et l’on sait pourquoi', () => {
    const e = nommer(maison('four_pain', { legumes: 60, ble: 30 }, { seuls: 3 }), 0.6);
    expect(S.cuisineDuJour(e)!.menu!.recette).toBe('pain_blanc');
    const soupe = ok(S.imposerPlat(e, 'soupe')).etat;
    expect(S.cuisineDuJour(soupe)).toMatchObject({ menu: { recette: 'soupe' }, impose: { recette: 'soupe' } });
    const potee = ok(S.imposerPlat(e, 'potee')).etat;
    expect(S.cuisineDuJour(potee)!.menu!.recette).toBe('pain_blanc');
    expect(S.cuisineDuJour(potee)!.impose!.raison).toMatch(/Il manque des choux/);
    expect(S.cuisineDuJour(ok(S.imposerPlat(potee, null)).etat)!.impose).toBeUndefined();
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
    expect(AU_FRAIS.every((t) => t in MEUBLES || t in MOBILIER)).toBe(true);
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
  it('« Tout ranger », et l’écran voit chaque meuble se remplir par huitièmes', { timeout: 60_000 }, () => {
    let e = maison('foyer', {}, { meuble: 'caisse', terre: { legumes: 9 } });
    const caisse = e.meubles.find((f) => f.type === 'caisse')!.id;
    // Le sac est plein : il reste la caisse.
    e = { ...e, simulation: { ...e.simulation!, stocks: e.simulation!.stocks.map((s) => (s.baluchon ? { ...s, contenu: { ...s.contenu, pain: 40 } } : s)) } };
    expect(S.reserveDe(e, caisse)).toMatchObject({ plein: 0, occupe: 0 });
    // La case décochée, il ne range les vivres que sur ordre, d'un seul toucher.
    e = ok(S.reglerRangementAuto(e, false)).etat;
    expect(S.reserveDe(S.avancer(e, 6), caisse)!.occupe).toBe(0);
    e = ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'ranger' })).etat;
    e = S.avancer(e, 6);
    expect(e.simulation!.personnes[0]!.ordres).toEqual([]);
    expect(refus(S.ordonner(e, S.ID_JOUEUR, { genre: 'ranger' }))).toMatch(/rien à ranger/);
    const v = S.reserveDe(e, caisse)!;
    expect(v.occupe).toBeGreaterThan(5);
    expect(v.plein * 8).toBe(Math.round(v.plein * 8));
    expect(v).toMatchObject({ principale: 'legumes', lieu: 'meuble', nom: 'Caisse de bois' });
    expect(v.contenu[0]!.garde).toBe('2 ans');
    expect(S.ouEstRangee(e, 'legumes')[0]!.objetId).toBe(caisse);
    expect(S.reserves(e).map((l) => l.nom)).toContain('Maison');
  });
  it('un ouvrier, lui, range de lui-même ; seul, une alerte douce propose de le faire', { timeout: 60_000 }, () => {
    const seul = maison('foyer', {}, { meuble: 'caisse', terre: { legumes: 18 } });
    expect(S.alertes(seul).find((x) => x.id === 'tout_ranger')).toMatchObject({ niveau: 'info', phrase: 'Les légumes attendent par terre et s’abîment : dis « Tout ranger » pour les mettre au sec.' });
    const e = maison('foyer', {}, { meuble: 'caisse', terre: { legumes: 18 }, seuls: 2 });
    expect(S.alertes(e).some((x) => x.id === 'tout_ranger')).toBe(false);
    const apres = S.avancer(e, 8);
    expect(apres.simulation!.stocks.find((s) => s.id === 'sol-800')).toBeUndefined();
    verifierComptes(apres);
  });
  const conserver = (type: string, terre: Vivres, plus: Parameters<typeof maison>[2] = {}): { e: EtatJeu; id: string } => {
    const e0 = maison('foyer', {}, { ...plus, terre });
    const d = M.carteDe(e0)!.depart;
    const r = type === 'fumoir' ? M.poserExterieur(e0, { type, point: { x: d.x + 30, y: d.y + 26 } }) : M.poserMeuble(e0, { type, point: { x: d.x + 22.5, y: d.y + 15.2 }, angle: 0 });
    const e = pret(ok(r).etat);
    return { e, id: [...e.meubles, ...e.exterieurs].find((x) => x.type === type)!.id };
  };
  it('le fumoir : sur ordre pour le joueur, dans sa liste pour un ouvrier ; le poisson devient fumé, la viande y pend', { timeout: 60_000 }, () => {
    const { e, id } = conserver('fumoir', { poisson: 3, viande: 2 });
    expect(S.fournee(e, id)).toMatchObject({ nom: 'Fumer', possible: true });
    expect(S.reserveDe(S.avancer(e, 5), id)!.occupe).toBe(0);
    let f = ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'conserver', objetId: id }, { file: false })).etat;
    f = S.avancer(f, 5);
    expect(S.stockDeLObjet(f, id)!.contenu).toEqual({ poisson_fume: 3, viande: 2 });
    expect(refus(S.ordonner(f, S.ID_JOUEUR, { genre: 'conserver', objetId: id }))).toMatch(/ni viande ni poisson/);
    verifierComptes(f);
    const aide = conserver('fumoir', { poisson: 3, viande: 2 }, { seuls: 2 });
    // Comme toute transformation : rien tant qu'on ne le lui a pas confié.
    expect(S.stockDeLObjet(S.avancer(aide.e, 8), aide.id)!.contenu.poisson_fume ?? 0).toBe(0);
    const confie = { ...aide.e, simulation: { ...aide.e.simulation!, personnes: aide.e.simulation!.personnes.map((q) => (q.statut === 'solde' ? { ...q, consignes: [{ travaux: ['conserver' as const] }] } : q)) } };
    const g = S.avancer(confie, 8);
    expect(S.stockDeLObjet(g, aide.id)!.contenu.poisson_fume).toBeGreaterThan(2);
    verifierComptes(g);
    expect(lireSimulation(JSON.parse(JSON.stringify(g.simulation)))).toEqual(g.simulation);
  });
  it('le séchoir ne prend que des herbes, et personne ne s’en fait un repas', { timeout: 60_000 }, () => {
    const { e, id } = conserver('sechoir_herbes', { legumes: 20 }, { especes: { herbes: 4 } });
    const f = S.avancer(ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'conserver', objetId: id }, { file: false })).etat, 4);
    expect(S.stockDeLObjet(f, id)!.contenu.legumes).toBeGreaterThan(3);
    expect(S.stockDeLObjet(f, id)!.contenu.legumes).toBeLessThanOrEqual(4);
    const sans = conserver('sechoir_herbes', { legumes: 20 });
    expect(S.fournee(sans.e, sans.id)).toMatchObject({ possible: false, raison: 'Il n’y a pas d’herbes à sécher près d’ici : sèmes-en d’abord.' });
  });
  describe('commander au fumoir et au séchoir', () => {
    const relue = (e: EtatJeu): void => expect(lireSimulation(JSON.parse(JSON.stringify(e.simulation)))).toEqual(e.simulation);
    const dedans = (e: EtatJeu, id: string) => S.stockDeLObjet(e, id)!.contenu;
    it('seul, il s’y met de lui-même parce qu’on l’a commandé : du poisson, et la viande reste où elle est', { timeout: 60_000 }, () => {
      const { e, id } = conserver('fumoir', { poisson: 3, viande: 2 });
      const c = ok(S.commanderConserve(e, { objetId: id, quoi: 'poisson' })).etat;
      expect(S.lireConserves(c, id)).toMatchObject({ cours: { quoi: 'poisson', quantite: 3, ordre: { combien: 1 } }, ordres: [], offres: [{ quoi: 'poisson', la: 3, auPlus: 6 }, { quoi: 'viande', la: 2 }] });
      relue(c);
      const f = S.avancer(c, 6);
      expect(dedans(f, id)).toEqual({ poisson_fume: 3 });
      expect(f.simulation!.stocks.reduce((n, s) => n + (s.contenu.viande ?? 0), 0)).toBeGreaterThan(1.5);
      // C'est fait : la file n'existe plus, et il ne fume plus rien sans ordre.
      expect('conserves' in f.simulation!.cuisine!).toBe(false);
      verifierComptes(f);
      expect(dedans(S.avancer(f, 6), id).viande ?? 0).toBe(0);
    });
    it('une file : ce dont on n’a pas de quoi attend sans rien bloquer ; oublier, passer devant, presser', { timeout: 60_000 }, () => {
      const { e, id } = conserver('fumoir', { viande: 4 });
      let c = ok(S.commanderConserve(e, { objetId: id, quoi: 'poisson', combien: 2 })).etat;
      c = ok(S.commanderConserve(c, { objetId: id, quoi: 'viande' })).etat;
      const v = S.lireConserves(c, id)!;
      expect(v.cours).toMatchObject({ quoi: 'viande' });
      expect(v.ordres).toMatchObject([{ quoi: 'poisson', combien: 2, raison: 'Il n’y a pas de poisson frais à fumer près d’ici.' }]);
      c = ok(S.presserConserve(c, v.cours!.ordre!.id, true)).etat;
      c = ok(S.avancerConserve(c, v.cours!.ordre!.id)).etat;
      expect(c.simulation!.cuisine!.conserves!.map((o) => [o.quoi, o.combien, !!o.presse])).toEqual([['viande', 1, true], ['poisson', 2, false]]);
      relue(c);
      const f = S.avancer(c, 6);
      expect(dedans(f, id)).toEqual({ viande: 4 });
      expect(f.simulation!.cuisine!.conserves).toMatchObject([{ quoi: 'poisson', combien: 2 }]);
      const o = ok(S.oublierConserve(f, f.simulation!.cuisine!.conserves![0]!.id)).etat;
      expect('conserves' in o.simulation!.cuisine!).toBe(false);
      expect(refus(S.oublierConserve(o, 'rien'))).toMatch(/plus commandé/);
      verifierComptes(o);
    });
    it('neuf de chaque ; au séchoir des herbes, au fumoir jamais ; le même ordre s’ajoute', () => {
      const { e, id } = conserver('fumoir', { poisson: 3 });
      let c = ok(S.commanderConserve(e, { objetId: id, quoi: 'poisson', combien: 5 })).etat;
      c = ok(S.commanderConserve(c, { objetId: id, quoi: 'poisson', combien: 4 })).etat;
      expect(c.simulation!.cuisine!.conserves).toMatchObject([{ combien: 9 }]);
      refus(S.commanderConserve(c, { objetId: id, quoi: 'poisson' }));
      refus(S.commanderConserve(c, { objetId: id, quoi: 'herbes' }));
      refus(S.commanderConserve(c, { objetId: 'rien', quoi: 'poisson' }));
      refus(S.commanderConserve(c, { objetId: id, quoi: 'viande', pour: 'personne' }));
    });
    it('un fumage d’une ancienne partie, commencé avant : il se finit comme avant ; un fumoir démoli emporte ses ordres', { timeout: 60_000 }, () => {
      const { e, id } = conserver('fumoir', { poisson: 3, viande: 2 });
      const s = S.stockDeLObjet(e, id)!.id;
      const vieux = { ...e, simulation: { ...e.simulation!, cuisine: { ...e.simulation!.cuisine!, fournees: { [s]: 1 } } } };
      expect(S.lireConserves(vieux, id)!.cours).toMatchObject({ quoi: 'poisson', quantite: 5 });
      const f = S.avancer(ok(S.ordonner(vieux, S.ID_JOUEUR, { genre: 'conserver', objetId: id }, { file: false })).etat, 5);
      expect(dedans(f, id)).toEqual({ poisson_fume: 3, viande: 2 });
      verifierComptes(f);
      const c = ok(S.commanderConserve(e, { objetId: id, quoi: 'poisson' })).etat;
      const sans = S.avancer(ok(M.supprimerExterieur({ ...c, simulation: { ...c.simulation!, personnes: c.simulation!.personnes.map((p) => ({ ...p, autonome: false })) } }, id)).etat, 48);
      expect('conserves' in sans.simulation!.cuisine!).toBe(false);
      verifierComptes(sans);
    });
  });
  it('déclarer un objet commun se retient, sans rien changer pour l’instant', () => {
    const { e, id } = conserver('fumoir', {});
    const c = ok(S.declarerCommun(e, id)).etat;
    expect(S.estCommun(c, id)).toBe(true);
    expect(S.estCommun(ok(S.declarerCommun(c, id, false)).etat, id)).toBe(false);
    expect(lireSimulation(JSON.parse(JSON.stringify(c.simulation)))).toEqual(c.simulation);
  });
  it('dans l’Atelier ou réglage éteint, rien ne plante', () => {
    for (const e of [M.etatInitial(), nouvelle(1)]) for (const f of [S.reserves, S.seGate, S.cultures, S.recettes, S.cuisineDuJour, S.secheresse, S.cultureConseillee] as ((x: EtatJeu) => unknown)[]) expect(() => f(e)).not.toThrow();
    expect(S.seGate(nouvelle(1))).toEqual([]);
    void rect;
  });
});
