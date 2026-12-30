import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Peintre } from '../../src/catalogue/peintre';
import { climatPour, generateur } from '../../src/carte';
import { domaine, familles, jusqua } from '../../src/jeu/banc/domaine';
import { avecSim, donner, engager } from '../../src/jeu/banc/ferme';
import { auDebutDe, auRang, unVillage } from '../../src/jeu/banc/village';
import type { EtatJeu } from '../../src/jeu/contrat';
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
  it('pas encore paysan libre, ou aucune famille : une phrase seule', () => {
    const seul = paysan(avecSim(village, { familles: { ...village.simulation!.familles!, familles: [] } }));
    for (const [e, dit] of [[auRang(village, 1, 3), 'au niveau 6'], [seul, 'Aucune famille ne vit encore chez toi']] as const) {
      const p = ouvrir(e, 'Impôts');
      expect(p.texte()).toContain(dit);
      expect([p.cle('impots/appliquer'), p.cle('impots/grace'), p.cle('impot/loyer')]).toEqual([undefined, undefined, undefined]);
    }
  });
});
