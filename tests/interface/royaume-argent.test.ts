import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Peintre } from '../../src/catalogue/peintre';
import { MEUBLES } from '../../src/donnees/meubles';
import { climatPour, generateur } from '../../src/carte';
import { domaine, familles, jusqua } from '../../src/jeu/banc/domaine';
import { avecSim, donner, engager } from '../../src/jeu/banc/ferme';
import { auDebutDe, auRang, unVillage } from '../../src/jeu/banc/village';
import type { EtatJeu } from '../../src/jeu/contrat';
import { detailDe } from '../../src/jeu/interface/royaume/avoir';
import { raisonCourte } from '../../src/jeu/interface/royaume/commerce';
import { avecMarchand, creerExemple } from '../../src/jeu/interface/royaume/exemple';
import type { Commande } from '../../src/jeu/interface/royaume/outils';
import { creerPageRoyaume } from '../../src/jeu/interface/royaume/page';
import type { EcranRoyaume } from '../../src/jeu/interface/royaume/rubriques';
import { brancherCarte } from '../../src/modele';
import * as S from '../../src/simulation';
import { type FauxElement, faussePage } from './faux-dom';

/** Les pages d'Argent au standard. C'est de l'argent : chaque bouton fait exactement ce que fait la simulation, et ce qui engage se lit avant. */
const peintre = { poser: () => {}, oublier: () => {} } as unknown as Peintre;
const vu = (e: FauxElement): string => (e.className === 'voix-r' ? '' : e.enfants.map((x) => (typeof x === 'string' ? x : vu(x))).join('')).replace(/[\u00a0\u202f]/g, ' ');
function ouvrir(depart: EtatJeu, ecran: EcranRoyaume) {
  const o = { etat: depart, partis: 0 };
  const page = creerPageRoyaume(peintre, { niveaux: true, metiers: true, ferme: () => {}, montrer: () => {}, lire: () => {}, versMarchand: () => void o.partis++, agir: (c: Commande) => { const r = c(o.etat); if (r.ok) o.etat = r.etat; return r; }, commerce: { lire: S.lireCommerce, echanger: S.echanger, nourriture: S.nourritureApres } });
  page.ouvrir(o.etat, ecran);
  const racine = page.element as unknown as FauxElement;
  const contenu = (): FauxElement => racine.tous().find((e) => e.className === 'contenu')!;
  const cle = (c: string): FauxElement | undefined => racine.tous().find((e) => e.dataset['cle'] === c);
  return { racine, contenu, cle, etat: () => o.etat, partis: () => o.partis,
    toucher(...l: string[]) { for (const c of l) { const b = cle(c); if (!b) throw new Error(`rien à toucher : ${c}`); b.click(); page.suivre(o.etat, Infinity); } },
    texte: () => vu(contenu()),
    /** Le nom en haut de la page ouvre les pages d'Argent. */
    bulle() { cle('nom-de-page')!.click(); return racine.tous().filter((e) => (e.dataset['cle'] ?? '').startsWith('ecran/')); },
    /** La ligne ou la case qui porte ce titre. */
    ligne: (titre: string): string[] => { const l = contenu().tous().find((e) => e.className.startsWith('ligne-r') && e.tous().some((x) => x.balise === 'b' && vu(x) === titre)); return l ? [...l.tous().filter((e) => ['doux', 'manque-r'].includes(e.className)).map(vu), ...l.tous().filter((e) => e.balise === 'button').map((e) => `${e.disabled ? '(gris) ' : ''}${vu(e)}`)] : []; } };
}
const ok = (r: S.ResultatTache): EtatJeu => { if (!r.ok) throw new Error(r.raison); return r.etat; };
const pieces = (e: EtatJeu): number => e.simulation!.pieces;
const loin = (e: EtatJeu): EtatJeu => avecSim(e, { personnes: e.simulation!.personnes.map((p) => (p.id === S.ID_JOUEUR ? { ...p, x: p.x - 30 } : p)) });

let village: EtatJeu;
let demande: EtatJeu;
beforeAll(() => {
  for (const [k, v] of Object.entries(faussePage())) vi.stubGlobal(k, v);
  brancherCarte(generateur, climatPour);
  const { o } = domaine();
  let e = auDebutDe(unVillage(6), 'ordinaire');
  e = avecSim(e, { familles: { ...e.simulation!.familles!, prochaine: Number.MAX_SAFE_INTEGER } });
  e = ok(S.activerMobilier(avecSim(e, { pieces: 1240 })));
  for (const [r, n] of [['bois', 124], ['pain', 78], ['legumes', 23]] as const) e = donner(e, r, n, { x: o.x + 12, y: o.y + 10 });
  village = engager(e, 'paysan', { x: o.x + 10, y: o.y + 8 });
  demande = jusqua(village, (x) => S.lireAuVillage(x)!.bras?.etape === 'demande' && x.horloge.heure > 9 && x.horloge.heure < 12, 24 * 30);
}, 240_000);
afterAll(() => void vi.unstubAllGlobals());

describe('la page « Commerce », le marchand', () => {
  it('un chef-d’œuvre se vend tout en bas des ressources, dans le même panier, après un « Oui »', () => {
    const base = avecMarchand(village);
    const range = { id: 'occasion-900', type: 'arbre_oiseaux', modele: 0, graine: 1, finition: 'dore', qualite: 1, maisonId: base.maisons[0]!.id, depuis: 0 };
    const tapis = { ...range, id: 'occasion-901', type: 'tapisserie', finition: MEUBLES['tapisserie']!.finition };
    const p = ouvrir(avecSim(base, { ranges: [range, tapis] as unknown as NonNullable<NonNullable<EtatJeu['simulation']>['ranges']> }), 'Commerce');
    const t = p.texte();
    expect(t.indexOf('Tes meubles')).toBeGreaterThan(t.indexOf('moitié prix'));
    p.toucher('offre/meuble/occasion-900');
    expect(p.texte()).toContain('120 aujourd’hui, le reste en six passages');
    p.toucher('offre/vendre/bois', 'vendre/bois/dix', 'offre/meuble/occasion-900', 'offre/meuble/occasion-900');
    p.toucher('meuble/occasion-900/plus');
    expect(p.texte()).toContain('Tu reçois 120 pièces');
    const avant = p.etat();
    p.toucher('conclure');
    expect(pieces(p.etat())).toBe(pieces(avant));
    expect(p.texte()).toContain('Il emporte ton meuble : arbre aux oiseaux');
    p.toucher('oui/conclure');
    expect(pieces(p.etat()) - pieces(avant)).toBe(120);
    expect(p.etat().simulation!.ranges!.map((x) => x.id)).toEqual(['occasion-901']);
    expect(p.etat().simulation!.marchandDoit!.reste).toBeGreaterThan(600);
    expect(p.texte()).toContain('Ton panier est vide');
  });
  it('un habit plus cher que sa bourse : ce qu’il donne aujourd’hui, et le reste en six passages', () => {
    const base = avecMarchand(village);
    const moi = base.simulation!.personnes.find((q) => q.id === S.ID_JOUEUR)!;
    const p = ouvrir(donner(base, 'habits_cour', 1, { x: moi.x, y: moi.y }), 'Commerce');
    p.toucher('offre/vendre/habits_cour', 'vendre/habits_cour/plus');
    const v = S.lireCommerce(p.etat())!;
    const { recu } = S.compter({ habits_cour: 1 }, {}, v.achetes, v.faveur);
    expect(recu).toBeGreaterThan(200);
    expect(p.texte()).toContain('Tu reçois 120 pièces');
    expect(p.texte()).toContain(`Et ${recu - 120} de plus en six passages`);
    const avant = p.etat();
    p.toucher('conclure');
    expect([pieces(p.etat()) - pieces(avant), p.etat().simulation!.marchandDoit!.reste]).toEqual([120, recu - 120]);
  });
  it('ce que le marchand doit encore se lit sur la page Commerce, et dans l’avoir', () => {
    const e = avecSim(avecMarchand(village), { marchandDoit: { reste: 640, part: 107 } });
    const p = ouvrir(e, 'Commerce');
    expect(p.texte()).toContain('Il te doit encore 640 pièces, et t’en rend 107 à chaque passage');
    const rendu = avecSim(e, { marchandDoit: { reste: 533, part: 107 }, personnes: e.simulation!.personnes.map((q) => (q.etal ? { ...q, etal: { ...q.etal, rendu: 107 } } : q)) });
    expect(ouvrir(rendu, 'Commerce').texte()).toContain('Il t’a rendu 107 pièces, et t’en doit encore 533');
    expect(ouvrir(avecMarchand(village), 'Commerce').texte()).not.toContain('doit encore');
    expect(detailDe(e, 'pieces').lignes.map((x) => x.titre)).toEqual(['Ta bourse', 'Le marchand te doit']);
  });
  it('une case ouvre son compteur ; la pastille reste quand elle se referme ; le total est celui de l’échange', () => {
    const p = ouvrir(avecMarchand(village), 'Commerce');
    expect(p.texte()).toContain('Il reste jusqu’à 17 h, avec 120 pièces');
    expect(p.texte()).toContain('Ton panier est vide');
    expect([p.cle('conclure')!.disabled, p.cle('vider')!.disabled]).toEqual([true, true]);
    p.toucher('offre/vendre/bois', 'vendre/bois/dix', 'vendre/bois/plus');
    expect(p.cle('offre/vendre/bois')!.querySelector('.pastille-r')!.textContent).toBe('11');
    p.toucher('offre/vendre/pain');
    expect(p.cle('vendre/bois/plus')).toBeUndefined();
    expect(p.cle('offre/vendre/bois')!.querySelector('.pastille-r')!.textContent).toBe('11');
    p.toucher('sens/acheter', 'offre/acheter/pain', 'acheter/pain/plus');
    const v = S.lireCommerce(p.etat())!;
    const { recu, paye } = S.compter({ bois: 11 }, { pain: 1 }, v.achetes, v.faveur);
    expect(p.texte()).toContain(`Tu reçois ${recu - paye} pièces11 bois, 1 pain`);
    const avant = pieces(p.etat());
    p.toucher('conclure');
    expect(pieces(p.etat()) - avant).toBeCloseTo(recu - paye);
    expect(p.texte()).toContain('Ton panier est vide');
  });
  it('un panier de cent pièces ou plus, un meuble cher : « Oui » d’abord', () => {
    const p = ouvrir(avecSim(avecMarchand(village), { pieces: 9000 }), 'Commerce');
    p.toucher('sens/acheter');
    for (const x of S.lireCommerce(p.etat())!.acheter) p.toucher(`offre/acheter/${x.ressource}`, `acheter/${x.ressource}/dix`);
    const v = S.lireCommerce(p.etat())!;
    const { paye } = S.compter({}, Object.fromEntries(v.acheter.map((x) => [x.ressource, Math.min(10, Math.floor(x.quantite))])), v.achetes, v.faveur);
    expect(paye).toBeGreaterThanOrEqual(100);
    p.toucher('conclure');
    expect(pieces(p.etat())).toBe(9000);
    p.toucher('oui/conclure');
    expect(9000 - pieces(p.etat())).toBeCloseTo(paye);
    const riche = avecSim(village, { pieces: 9000 });
    const cher = S.lireAuVillage(riche)!.meubles.find((x) => !x.raison && x.prix >= 100)!;
    const q = ouvrir(riche, 'Commerce');
    q.toucher('commerce/village', 'volet/commander');
    while (!q.cle(`commander/${cher.type}`)) q.toucher('commander/plus');
    q.toucher(`commander/${cher.type}`);
    expect(pieces(q.etat())).toBe(9000);
    q.toucher(`oui/commander/${cher.type}`);
    expect(9000 - pieces(q.etat())).toBe(cher.prix);
  });
  it('sa bourse ne suffit pas, ou la mienne : on le dit, et « Conclure » est gris', () => {
    const e = avecMarchand(village);
    const p = ouvrir(avecSim(e, { pieces: 0 }), 'Commerce');
    p.toucher('sens/acheter', 'offre/acheter/clous', 'acheter/clous/dix');
    expect(p.texte()).toMatch(/Tu paies (\d+) pièces\d+ clous0 \/ \1/);
    expect(p.cle('conclure')!.disabled).toBe(true);
    const q = ouvrir(e, 'Commerce');
    q.toucher('offre/vendre/bois', ...Array(12).fill('vendre/bois/dix'), 'offre/vendre/pain', ...Array(7).fill('vendre/pain/dix'));
    expect(q.texte()).toContain('Il n’a que 120 pièces');
    expect(q.cle('conclure')!.disabled).toBe(true);
  });
  it('trop loin : dit une seule fois, avec « Y aller » ; pas sur chaque bête', () => {
    const p = ouvrir(loin(avecMarchand(village)), 'Commerce');
    for (const onglet of ['sens/vendre', 'sens/acheter', 'sens/betes']) { p.toucher(onglet); expect(p.texte().split('Approche-toi').length, onglet).toBe(2); }
    p.toucher('marchand/aller');
    expect(p.partis()).toBe(1);
    expect(ouvrir(avecMarchand(village), 'Commerce').cle('marchand/aller')).toBeUndefined();
  });
  it('les bêtes : une ligne chacune, la raison en court, l’achat immédiat au même prix ; le total seulement si le panier n’est pas vide', () => {
    const p = ouvrir(avecMarchand(village), 'Commerce');
    p.toucher('sens/betes');
    expect(p.ligne('Poule')).toEqual(['12 pièces. Il faut un enclos', '(gris) Par 4', '(gris) Acheter']);
    expect(p.ligne('Charrette')).toEqual(['160 pièces', 'Acheter']);
    expect(p.cle('conclure')).toBeUndefined();
    const avant = pieces(p.etat());
    p.toucher('bete/charrette');
    // Cent pièces ou plus : une question d'abord, et rien n'est payé.
    expect([avant - pieces(p.etat()), p.ligne('Acheter une charrette ?')]).toEqual([0, ['Pour 160 pièces', 'Oui']]);
    p.toucher('bete/charrette');
    expect(p.cle('oui/bete/charrette')).toBeUndefined();
    p.toucher('bete/charrette', 'oui/bete/charrette');
    expect(avant - pieces(p.etat())).toBe(160);
    p.toucher('sens/vendre', 'offre/vendre/bois', 'vendre/bois/dix', 'sens/betes');
    expect(p.cle('conclure')).toBeDefined();
  });
  it('pas assez de pièces pour une bête ou un meuble : « ce que j’ai / ce qu’il faut », et le bouton est gris', () => {
    const p = ouvrir(avecSim(avecMarchand(village), { pieces: 30 }), 'Commerce');
    p.toucher('sens/betes');
    const dit = (): (string | null)[] => p.contenu().tous().filter((e) => e.className === 'quantite-std').map((e) => e.getAttribute('aria-label'));
    expect(dit()).toContain('Tes pièces : 30 sur 160, il en manque 130');
    expect(p.cle('bete/charrette')!.disabled).toBe(true);
    const q = ouvrir(avecSim(village, { pieces: 1 }), 'Commerce');
    q.toucher('commerce/village', 'volet/commander');
    expect(q.contenu().tous().some((e) => /^Tes pièces : 1 sur \d+/.test(e.getAttribute('aria-label') ?? ''))).toBe(true);
  });
  it('les raisons, en court', () => {
    for (const [long, court] of [
      ['Approche-toi du marchand.', ''], ['Il te faut d’abord un enclos : une clôture fermée, avec un portail.', 'Il faut un enclos'], ['Plus de place : il faut 60 m² d’enclos par vache.', 'Plus de place dans l’enclos'],
      ['Ta clôture est ouverte : répare-la d’abord.', 'Ta clôture est ouverte'], ['Il lui faut un abri : une maison couverte ou une halle.', 'Il lui faut un abri'], ['Il te manque 40 pièces.', 'Il te manque 40 pièces'],
      ['Tu as de quoi abriter 2 bêtes, pas davantage : bâtis une halle, ou une autre maison.', 'Tu as de quoi abriter 2 bêtes'], ['Il faut de quoi nourrir toutes tes bêtes : garde au moins 40 bottes de fourrage, ou 80 de paille.', 'Garde d’abord 40 bottes de fourrage'],
    ] as const) expect(raisonCourte(long)).toBe(court);
  });
  it('pas là : quand il passe, ce qu’il achèterait, et ses bêtes repliées, sans bouton', () => {
    const p = ouvrir(village, 'Commerce');
    expect(p.texte()).toMatch(/Le marchand est en routeIl passe (demain|dans \d+ jours), (Printemps|Été|Automne), jour \d+/);
    expect(p.cle('prix/bois')).toBeUndefined();
    expect(p.contenu().tous().some((e) => e.getAttribute('aria-label') === 'Bois, 1,5\u00a0pièce')).toBe(true);
    expect(p.ligne('Poule')).toEqual([]);
    p.toucher('rangee/il-vendra');
    expect(p.ligne('Poule')).toEqual(['12 pièces. Il faut un enclos']);
    expect(p.ligne('Âne')).toEqual(['180 pièces']);
  });
  it('une partie qui commence : ni « Au village », ni point rouge ; « Marché » en gris dans la bulle', () => {
    const p = ouvrir(creerExemple('village'), 'Commerce');
    expect(p.cle('commerce/village')).toBeUndefined();
    const l = p.bulle();
    expect(l.map((e) => e.textContent)).toEqual(['Commerce', 'Impôts', 'Prêts', 'Marché']);
    expect([l[3]!.disabled, l.some((e) => e.querySelector('.point-r'))]).toEqual([true, false]);
  });
});

describe('la page « Commerce », au village', () => {
  it('« À faire » : une famille veut un ouvrier ; le point rouge mène à la page, puis au bon bouton', () => {
    const p = ouvrir(demande, 'Commerce');
    expect(p.bulle()[0]!.querySelector('.point-r')).not.toBeNull();
    expect(p.cle('commerce/village')!.getAttribute('aria-label')).toBe('Au village. 1 chose à faire');
    p.toucher('commerce/village');
    const b = S.lireAuVillage(demande)!.bras!;
    p.toucher('rangee/a-faire');
    expect(p.ligne(`Les ${b.nom} veulent ${b.personne}`)).toEqual([`${b.jours} jours, pour ${b.prix} pièces`, 'Non', 'Oui']);
    p.toucher('bras/oui');
    expect(pieces(p.etat()) - pieces(demande)).toBe(b.prix);
    expect(p.cle('rangee/a-faire')).toBeUndefined();
    expect(p.ligne(`${b.personne} est chez les ${b.nom}`)).toEqual([expect.stringMatching(/^Encore \d+ jours?$/), 'Rappeler']);
    p.toucher('bras/rappeler');
    expect(S.lireAuVillage(p.etat())!.bras).toBeUndefined();
  });
  it('acheter : « Payer » ne paraît que dès un, et dit exactement ce qui part', () => {
    const p = ouvrir(village, 'Commerce');
    p.toucher('commerce/village');
    const { famille } = S.lireAuVillage(village)!.offres.find((x) => x.ressource === 'pain')!;
    expect(p.cle(`village/acheter/${famille}/pain`)).toBeUndefined();
    for (let i = 0; i < 7; i++) p.toucher(`village/${famille}/pain/plus`);
    const payer = Number(/^Payer (\d+)$/.exec(p.cle(`village/acheter/${famille}/pain`)!.textContent)![1]);
    p.toucher(`village/acheter/${famille}/pain`);
    expect(pieces(village) - pieces(p.etat())).toBeCloseTo(payer);
  });
  it('leur vendre : Non, Bas, Juste, Haut ; « Garder pour toi » seulement quand c’est choisi', () => {
    const p = ouvrir(village, 'Commerce');
    p.toucher('commerce/village', 'volet/vendre');
    const presse = (): string[] => ['Non', 'Bas', 'Juste', 'Haut'].filter((m) => p.cle(`etal/pain/${m}`)!.getAttribute('aria-pressed') === 'true');
    expect([presse(), p.cle('garde/pain/plus')]).toEqual([['Non'], undefined]);
    p.toucher('etal/pain/Haut', 'garde/pain/plus');
    expect(p.etat().simulation!.familles!.village!.etal!.pain).toMatchObject({ prix: 1.25, garde: 1 });
    expect(presse()).toEqual(['Haut']);
    p.toucher('etal/pain/Non');
    expect(p.etat().simulation!.familles!.village!.etal!.pain).toBeUndefined();
  });
  it('commander : le prix est sur le bouton, ce qui se fait vient d’abord ; sans artisan, « Chercher » mène à Voisins', () => {
    const p = ouvrir(village, 'Commerce');
    p.toucher('commerce/village', 'volet/commander');
    const m = S.lireAuVillage(village)!.meubles.find((x) => !x.raison)!;
    expect(p.cle(`commander/${m.type}`)!.textContent).toBe(`Commander${m.prix}`);
    p.toucher(`commander/${m.type}`);
    expect(pieces(village) - pieces(p.etat())).toBe(m.prix);
    expect(p.ligne(m.nom)[0]).toMatch(/^Chez les .+, prêt dans \d+ jours?$/);
    const seul = avecSim(village, { familles: { ...village.simulation!.familles!, familles: familles(village).filter((f) => f.metier === 'boulanger') } });
    const q = ouvrir(seul, 'Commerce');
    q.toucher('commerce/village', 'volet/commander', 'commander/chercher');
    expect(q.contenu().tous().find((e) => e.className === 'nom-page-r')!.textContent).toBe('Voisins');
  });
});

describe('la page « Impôts »', () => {
  const paysan = (e: EtatJeu): EtatJeu => auRang(e, 2, 6);
  const glisser = (p: ReturnType<typeof ouvrir>, n: number): void => { const c = p.cle('impot/loyer') as unknown as { value: string }; c.value = String(n); p.cle('impot/loyer')!.lancer('input'); };
  const gris = (p: ReturnType<typeof ouvrir>, c: string): boolean => p.cle(c)!.disabled;
  const cases = (p: ReturnType<typeof ouvrir>): (string | null)[] => p.contenu().tous().filter((e) => e.className.includes('effet-r')).map(vu);
  it('le curseur et le compteur se suivent ; les trois cases sont celles du jeu ; rien ne change avant « Appliquer »', () => {
    const e = paysan(village);
    const p = ouvrir(e, 'Impôts');
    expect(p.texte()).toContain('Loyer et cens10 %, supportable');
    expect(gris(p, 'impots/appliquer')).toBe(true);
    glisser(p, 60);
    const x = S.essayerImpots(e, { ...S.lireImpots(e)!.taux, loyer: 60 });
    expect(p.texte()).toContain('60 %, insoutenable');
    expect((p.cle('impot/loyer/compte/champ') as unknown as { value: string }).value).toBe('60');
    expect(x.partiraient).toBeGreaterThan(1);
    expect(cases(p)[1]).toBe(`${x.partiraient} partiraientLes familles`);
    expect(p.texte()).toContain(x.alerte!.replace(/[\u00a0\u202f]/g, ' '));
    expect(p.etat()).toBe(e);
    p.toucher('impot/loyer/compte/moins');
    expect(p.texte()).toContain('59 %, insoutenable');
    glisser(p, 0);
    expect(p.texte()).toContain('Loyer et censaucun');
    glisser(p, 18);
    p.toucher('impots/appliquer');
    expect(S.lireImpots(p.etat())!.taux.loyer).toBe(18);
    expect(gris(p, 'impots/appliquer')).toBe(true);
    expect(p.texte()).toContain('18 %, supportable');
  });
  it('« Faire grâce » : une à la fois, et le bouton compte les jours', () => {
    const p = ouvrir(paysan(village), 'Impôts');
    const avant = S.lireImpots(p.etat())!.estime;
    p.toucher('impots/grace');
    expect(S.lireImpots(p.etat())!.grace).toBe(0);
    p.toucher('oui/impots/grace');
    expect(S.lireImpots(p.etat())!.estime).toBeCloseTo(Math.min(100, avant + 15));
    expect(p.cle('impots/grace')!.textContent).toBe('Grâce : encore 12 jours');
    expect(gris(p, 'impots/grace')).toBe(true);
    expect(p.texte()).toContain('personne ne te doit rien');
  });
  it('plusieurs impôts : un cadre et un montant chacun', () => {
    const p = ouvrir(auRang(village, 5, 21), 'Impôts');
    expect(p.contenu().tous().filter((e) => e.className === 'cadre-r impot-r').length).toBe(S.lireImpots(p.etat())!.impots.length);
    expect(p.texte()).toMatch(/Sur le revenu de chaque foyer : \d+ par an/);
  });
  it('pas encore paysan libre : une phrase seule ; aucune famille : la phrase, et le réglage', () => {
    const seul = paysan(avecSim(village, { familles: { ...village.simulation!.familles!, familles: [] } }));
    const p = ouvrir(auRang(village, 1, 3), 'Impôts');
    expect(p.texte()).toContain('au niveau 6');
    expect([p.cle('impots/appliquer'), p.cle('impots/grace'), p.cle('impot/loyer')]).toEqual([undefined, undefined, undefined]);
    // Sans famille, le taux se règle quand même : on peut le baisser avant la prochaine.
    const q = ouvrir(seul, 'Impôts');
    expect(q.texte()).toContain('Aucune famille ne vit encore chez toi');
    expect([q.cle('impots/grace'), cases(q)]).toEqual([undefined, []]);
    q.toucher('impot/loyer/compte/moins', 'impots/appliquer');
    expect(S.lireImpots(q.etat())!.taux.loyer).toBe(9);
  });
});

describe('la page « Prêts »', () => {
  const PREND = 'Si elle ne suffit pas, il prendra aussi des marchandises, les moins chères d’abord : jamais tes vivres, tes outils ni ton bois, ni ce que garde un coffre. Il rend ce qu’il a pris de trop.';
  const bourgeois = (plus: Partial<NonNullable<EtatJeu['simulation']>> = {}): EtatJeu => { const e = auRang(village, 4, 16); return avecSim(e, { pieces: 300, ...plus, attelage: { betes: [{ id: 'bete-900', espece: 'cheval', nom: 'Bayard', x: 0, y: 0, etat: 1 }], charrettes: [], brouettes: [] } as never }); };
  const GAGE = 'bete/bete-900';
  /** Le banquier, sans qu'aucun ne vive ici : par lettre. Avec une famille de banquiers : tout de suite. */
  const avecBanquier = (e: EtatJeu): EtatJeu => avecSim(e, { familles: { ...e.simulation!.familles!, familles: familles(e).map((f, i) => (i === 5 ? { ...f, metier: 'banquier' as const } : f)) } });
  const etiquettes = (p: ReturnType<typeof ouvrir>): (string | null)[] => p.contenu().tous().filter((e) => e.className === 'quantite-std').map((e) => e.getAttribute('aria-label'));
  it('sans dette : trois prêteurs, la raison de ceux qui refusent, et ni « À faire » ni point rouge', () => {
    const p = ouvrir(auRang(village, 1, 3), 'Prêts');
    expect(p.cle('rangee/a-faire')).toBeUndefined();
    expect(p.texte()).not.toContain('Ta dette');
    expect(['marchand', 'suzerain', 'banquier'].map((x) => p.cle(`preteur/${x}`)!.disabled)).toEqual([true, true, true]);
    expect(p.texte()).toContain('Il prête quand il est là, à son étaljusqu’à 400');
    expect(p.texte()).toContain('au niveau 6');
    expect(p.texte()).toContain('au niveau 11');
    expect(p.bulle()[2]!.querySelector('.point-r')).toBeNull();
  });
  it('emprunter : gris tant que la garantie ne suffit pas ; ce qu’il prendrait se lit avant ; la somme reçue est celle écrite', () => {
    const e = avecBanquier(bourgeois());
    const p = ouvrir(e, 'Prêts');
    p.toucher('preteur/banquier');
    expect(p.texte()).toContain('Il manque 100 pièces de garantie');
    expect(etiquettes(p)).toContain('Ta garantie : 0 sur 100, il en manque 100');
    expect(p.cle('pret/emprunter')!.disabled).toBe(true);
    p.toucher(`gage/${GAGE}`);
    expect(p.cle(`gage/${GAGE}`)!.getAttribute('aria-pressed')).toBe('true');
    const texte = p.texte();
    const avant = 'Si tu ne rends pas : d’abord les pièces de ta bourse (pas le coffre), puis ta garantie : Bayard, ton cheval. Il peut aussi prendre des marchandises.';
    expect(texte).toContain(avant);
    expect(texte.indexOf(avant)).toBeLessThan(texte.indexOf('Tu rendras 110 pièces'));
    // La voix garde la règle entière.
    expect(p.contenu().tous().some((x) => x.className === 'voix-r' && x.textContent.endsWith(PREND))).toBe(true);
    expect(texte).not.toContain('bâtir sur cette terre');
    expect(texte).toContain('ni le vendre ni le démolir');
    expect(p.cle('pret/emprunter')!.textContent).toBe('Emprunter');
    p.toucher('pret/emprunter');
    expect(pieces(p.etat()) - 300).toBe(100);
    expect(S.lirePrets(p.etat())!.prets[0]).toMatchObject({ du: 100, prete: 100 });
    expect(p.cle('pret/emprunter')).toBeUndefined();
    expect(p.texte()).toContain(PREND);
  });
  it('par lettre : « Écrire », puis « Réponse dans 3 jours », sans bouton', () => {
    const p = ouvrir(bourgeois(), 'Prêts');
    p.toucher('preteur/suzerain', `gage/${GAGE}`);
    expect(p.cle('pret/emprunter')!.textContent).toBe('Écrire');
    p.toucher('pret/emprunter');
    expect(pieces(p.etat())).toBe(300);
    expect(p.ligne('Le seigneur du pays : 100 pièces')).toEqual(['Réponse dans 3 jours. En garantie : Bayard']);
    expect(p.cle('rangee/a-faire')).toBeUndefined();
  });
  it('une terre en garantie : on n’y bâtira pas, c’est dit avant', () => {
    const e = avecBanquier(bourgeois());
    const terre = S.lirePrets(e)!.gages.find((g) => g.genre === 'terre')!;
    const p = ouvrir(e, 'Prêts');
    p.toucher('preteur/banquier', ...(p.cle('gages/plus') ? ['gages/plus'] : []));
    if (p.cle('gages/plus')) p.toucher('gages/plus');
    p.toucher(`gage/${terre.cle}`);
    expect(p.texte()).toContain('Tu ne pourras pas bâtir sur cette terre avant d’avoir rendu.');
    expect(p.cle(`gage-voir/${terre.cle}`)).toBeDefined();
  });
  it('une dette : rendre une partie, demander douze jours deux fois au plus, tout rendre', () => {
    const p = ouvrir(ok(S.emprunter(avecBanquier(bourgeois()), 'banquier', 200, [GAGE])), 'Prêts');
    const { id } = S.lirePrets(p.etat())!.prets[0]!;
    const du = (): number | undefined => S.lirePrets(p.etat())!.prets[0]?.du;
    expect(p.ligne('Le banquier : 200 pièces')).toEqual(['À rendre dans 48 jours']);
    expect(p.ligne('12 jours de plus')).toEqual(['10 pièces de plus à rendre', 'Demander']);
    p.toucher(`delai/${id}`);
    expect(du()).toBe(210);
    p.toucher(`delai/${id}`);
    expect([du(), p.cle(`delai/${id}`)]).toEqual([220, undefined]);
    p.toucher(`rendre/${id}/moins`);
    const avant = pieces(p.etat());
    p.toucher(`rendre/${id}`);
    expect([avant - pieces(p.etat()), p.ligne('Rendre une partie ?')]).toEqual([0, ['Pour 219 pièces', 'Oui']]);
    p.toucher(`oui/rendre/${id}`);
    expect([avant - pieces(p.etat()), du()]).toEqual([219, 1]);
    p.toucher(`rendre/${id}`);
    expect(S.lirePrets(p.etat())!.prets).toEqual([]);
    expect(p.texte()).not.toContain('Ta dette');
  });
  it('bientôt à rendre : « À faire », le point rouge, et « 60 / 200 » quand la bourse ne suffit pas', () => {
    const e = ok(S.emprunter(avecBanquier(bourgeois()), 'banquier', 200, [GAGE]));
    const bientot = (n: number, jours: number): EtatJeu => avecSim(e, { pieces: n, prets: { ...e.simulation!.prets!, liste: e.simulation!.prets!.liste.map((x) => ({ ...x, fin: e.simulation!.pas + jours * 1440 })) } });
    const { id } = S.lirePrets(e)!.prets[0]!;
    expect(ouvrir(bientot(60, 13), 'Prêts').cle('rangee/a-faire')).toBeUndefined();
    const p = ouvrir(bientot(60, 12), 'Prêts');
    expect(p.bulle()[2]!.querySelector('.point-r')).not.toBeNull();
    const q = ouvrir(bientot(60, 6), 'Prêts');
    q.toucher('rangee/a-faire');
    expect(q.ligne('Rends 200 pièces')).toEqual(['Dans 6 jours', '(gris) Rendre']);
    expect(etiquettes(q)).toEqual(['Tes pièces : 60 sur 200, il en manque 140', 'Tes pièces : 60 sur 200, il en manque 140']);
    const r = ouvrir(bientot(500, 0), 'Prêts');
    expect(r.texte()).toContain('À rendre aujourd’hui, avant 18 h');
    r.toucher('rangee/a-faire', `faire/rendre/${id}`, `oui/faire/rendre/${id}`);
    expect([S.lirePrets(r.etat())!.prets.length, pieces(r.etat())]).toEqual([0, 300]);
  });
  it('les voisins : prêter, refuser, effacer ; celles qui doivent au marchand ne sont pas montrées', () => {
    const e = bourgeois();
    const [f, g] = familles(e);
    const demande = avecSim(e, { familles: { ...e.simulation!.familles!, village: { ...e.simulation!.familles!.village!, emprunt: { famille: f!.id, somme: 40, depuis: e.simulation!.pas } as never } } });
    const p = ouvrir(demande, 'Prêts');
    p.toucher('rangee/a-faire');
    expect(p.ligne(`Les ${f!.nom} veulent 40 pièces`)).toEqual(['Ils n’ont presque plus rien', 'Non', 'Oui']);
    p.toucher('emprunt/oui');
    expect(pieces(p.etat())).toBe(260);
    expect(p.ligne(`Les ${f!.nom}`)).toEqual(['Te doivent encore 40 pièces', 'Effacer']);
    p.toucher(`effacer/${f!.id}`);
    expect(S.lireAuVillage(p.etat())!.dettes.length).toBe(1);
    p.toucher(`oui/effacer/${f!.id}`);
    expect(S.lireAuVillage(p.etat())!.dettes).toEqual([]);
    const pauvre = ouvrir(avecSim(demande, { pieces: 12 }), 'Prêts');
    pauvre.toucher('rangee/a-faire');
    expect(pauvre.cle('emprunt/oui')!.disabled).toBe(true);
    expect(etiquettes(pauvre)).toContain('Tes pièces : 12 sur 40, il en manque 28');
    const auMarchand = avecSim(e, { familles: { ...e.simulation!.familles!, familles: familles(e).map((x) => (x.id === g!.id ? { ...x, compte: { ...x.compte!, dette: { a: 'marchand', prete: 50, capital: 50, courus: 0, maj: e.simulation!.pas, depuis: e.simulation!.pas } as never } } : x)) } });
    expect(ouvrir(auMarchand, 'Prêts').ligne(`Les ${g!.nom}`)).toEqual([]);
  });
});
