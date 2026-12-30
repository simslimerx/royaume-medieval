import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Peintre } from '../../src/catalogue/peintre';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { allumer } from '../../src/jeu/interface/morceaux';
import { avecMarchand, avecMineraux, creerExemple } from '../../src/jeu/interface/royaume/exemple';
import { creerVueLettre } from '../../src/jeu/interface/royaume/lettre';
import { rangerMetiers } from '../../src/jeu/interface/royaume/metiers';
import type { Commande } from '../../src/jeu/interface/royaume/outils';
import { type PageRoyaume, creerPageRoyaume } from '../../src/jeu/interface/royaume/page';
import { direOuvert, direProchain, echelleVisible, ouvertPar, parFamille } from '../../src/jeu/interface/royaume/rang';
import { type EcranRoyaume, ONGLETS_ROYAUME, cheminDe, rubriquesRoyaume } from '../../src/jeu/interface/royaume/rubriques';
import { MINERAUX_NEUFS, bref, lireRoyaume, parRubrique } from '../../src/jeu/interface/royaume/donnees';
import { brancherCarte, deserialiser } from '../../src/modele';
import * as S from '../../src/simulation';
import type { Simulation } from '../../src/simulation/contrat';
import { type FauxElement, faussePage } from './faux-dom';

const ok = (r: S.ResultatTache): EtatJeu => { if (!r.ok) throw new Error(r.raison); return r.etat; };
const sim = (e: EtatJeu, plus: Partial<Simulation>): EtatJeu => ({ ...e, simulation: { ...e.simulation!, ...plus } });
const valant = (e: EtatJeu, avoir: number): EtatJeu => S.avancer(sim(e, { pieces: e.simulation!.pieces + avoir + 1 - S.avoirDe(e).total }), 1);
const ecrit = (e: EtatJeu): EtatJeu => sim(e, { lettres: [...e.simulation!.lettres, { id: 'lettre-rang', genre: 'rang', surface: 0, rang: e.simulation!.richesse!.rang + 1, recue: e.simulation!.pas }] });
const peintre = { poser: () => {}, oublier: () => {} } as unknown as Peintre;

/** Une page ouverte, l'état derrière elle, et des doigts. */
function ouvrir(depart: EtatJeu, ecran: EcranRoyaume = 'Aujourd’hui', niveaux = true) {
  const o = { etat: depart, lues: [] as string[], page: null as unknown as PageRoyaume, menes: [] as string[] };
  o.page = creerPageRoyaume(peintre, { niveaux, metiers: niveaux, ferme: () => {}, montrer: () => {}, mener: (ou) => void o.menes.push(ou), lire: (id) => void o.lues.push(id), agir: (c: Commande) => { const r = c(o.etat); if (r.ok) o.etat = r.etat; return r; }, commerce: { lire: S.lireCommerce, echanger: S.echanger } });
  o.page.ouvrir(o.etat, ecran);
  const racine = (): FauxElement => o.page.element as unknown as FauxElement;
  const contenu = (): FauxElement => racine().tous().find((e) => e.className === 'contenu')!;
  const boutons = (texte: string): FauxElement[] => racine().tous().filter((e) => e.balise === 'button' && e.textContent === texte);
  return { ...o, racine, contenu, boutons, etat: () => o.etat, lues: o.lues,
    toucher(texte: string) { const [b] = boutons(texte); if (!b) throw new Error(`Pas de bouton « ${texte} »`); b.click(); o.page.suivre(o.etat, Infinity); },
    dit: () => racine().tous().find((e) => e.className.startsWith('reponse-r'))!.textContent };
}
/** Le nom en haut de la page : il ouvre la bulle de la rubrique où l'on est. */
const nomDePage = (p: ReturnType<typeof ouvrir>): FauxElement | undefined => p.contenu().tous().find((x) => x.dataset['cle'] === 'nom-de-page');
/** Tout ce qui se lit et se touche dans un écran. */
const mots = (c: FauxElement): string[] => c.tous().flatMap((e) => [...(['h2', 'h3', 'p', 'b', 'button', 'dd'].includes(e.balise) ? [`${e.balise} : ${e.textContent}`] : []), ...(e.dataset['cle'] ? [`touche ${e.dataset['cle']}`] : [])]);

let village: EtatJeu;
let mine: EtatJeu;
let riche: EtatJeu;
beforeAll(() => {
  for (const [k, v] of Object.entries(faussePage())) vi.stubGlobal(k, v);
  brancherCarte(generateur, climatPour);
  village = avecMarchand(creerExemple('village'));
  const parties = (JSON.parse(readFileSync(new URL('./parties-v3-042.json', import.meta.url), 'utf8')) as { parties: Record<string, string> }).parties;
  const lu = deserialiser(parties['mine, demeure et cuisinier']!);
  if (!lu.ok) throw new Error(lu.raison);
  mine = allumer(lu.etat, true);
  // De quoi remplir chaque section : deux filons connus, une charrette, de la terre de côté.
  mine = avecMarchand(sim(mine, { pieces: 2000, montagne: { ...mine.simulation!.montagne!, connus: [0, 1] }, terrassement: { ...mine.simulation!.terrassement!, deblais: 40 } }));
  mine = ok(S.acheterCharrette(mine));
  riche = ok(S.activerNiveaux(village));
}, 120_000);
afterAll(() => void vi.unstubAllGlobals());

describe('où tout se range', () => {
  it('éteint, les cinq onglets d’avant, un écran chacun, et rien de gris', () => {
    const r = rubriquesRoyaume(false, true);
    expect(r.map((x) => x.nom)).toEqual(ONGLETS_ROYAUME);
    expect(r.flatMap((x) => x.ecrans.map((e) => [e.ecran, e.bientot]))).toEqual(ONGLETS_ROYAUME.map((x) => [x, undefined]));
  });
  it('allumé, cinq rubriques ; chaque écran d’avant y est une seule fois', () => {
    const r = rubriquesRoyaume(true, true);
    expect(r.map((x) => x.nom)).toEqual(['Aujourd’hui', 'Mon rang', 'Gens', 'Domaine', 'Argent']);
    const ecrans = r.flatMap((x) => x.ecrans.flatMap((e) => e.ecran ?? []));
    expect(new Set(ecrans).size).toBe(ecrans.length);
    expect(ecrans).toEqual(expect.arrayContaining([...ONGLETS_ROYAUME]));
    for (const x of r) expect(x.ecrans.length).toBeLessThanOrEqual(5);
    expect(r.flatMap((x) => x.ecrans.flatMap((e) => [...(e.ecran ? [] : [e.nom]), ...(e.bientot ?? [])]))).toEqual(['Justice', 'Vassaux', 'Réputation', 'Chronique', 'Voisins', 'Ma famille', 'Lieux communs', 'Marché', 'Impôts', 'Prêts']);
    expect(rubriquesRoyaume(true, false).flatMap((x) => x.ecrans.map((e) => e.nom))).not.toContain('Métiers');
  });
  it('les phrases qui renvoient à une page disent son nom d’aujourd’hui', () => {
    expect((['Chasse', 'Familles', 'Gens', 'Échelle', 'Estime et réputation', 'Logements', 'Aujourd’hui'] as const).map(cheminDe)).toEqual(['Royaume, Domaine, Chasse', 'Royaume, Gens, Voisins', 'Royaume, Gens, Mes gens', 'Royaume, Mon rang, Niveaux', 'Royaume, Mon rang, Réputation', 'Royaume, Domaine, Maisons', 'Royaume, Aujourd’hui']);
    const sources = import.meta.glob<string>('../../src/**/*.ts', { query: '?raw', import: 'default', eager: true });
    expect(Object.entries(sources).flatMap(([f, t]) => (t.match(/(Royaume, )(Biens|Réserves)|Gens, (Ouvriers|Familles)\b|Mon rang, (Échelle|Estime)/g) ?? []).map((x) => `${f} : ${x}`))).toEqual([]);
  });
  it('rien ne s’est perdu : tout ce que montrait la page d’avant est dans la nouvelle', () => {
    for (const [nom, e] of [['village', village], ['mine', mine]] as const) {
      const avant = ouvrir(e, 'Aujourd’hui', false);
      const apres = ouvrir(e, 'Aujourd’hui', true);
      const lire = (p: ReturnType<typeof ouvrir>, ecrans: readonly EcranRoyaume[]): Set<string> => new Set(ecrans.flatMap((x) => {
        p.page.ouvrir(e, x);
        const l = mots(p.contenu());
        // Les replis de la page Réserves aussi, une fois, puis refermés.
        for (const t of x === 'Réserves' ? ['Tout montrer', 'Voir ce qui se garde, et où'] : []) if (p.boutons(t).length) { p.toucher(t); l.push(...mots(p.contenu())); }
        return l;
      }));
      const a = lire(avant, ONGLETS_ROYAUME);
      const b = lire(apres, rubriquesRoyaume(true, true).flatMap((r) => r.ecrans.flatMap((x) => x.ecran ?? [])));
      expect(a.size, nom).toBeGreaterThan(80);
      // « Outils » et « Bêtes » disent les mêmes choses autrement : on les cherche plus bas, une par une.
      const refaites = new Set(['Outils', 'Pêche et collets', 'Bêtes et charrettes'].flatMap((t) => { avant.page.ouvrir(e, 'Réserves'); const s = avant.contenu().tous().find((x) => x.balise === 'section' && x.tous().some((y) => y.balise === 'h2' && y.textContent === t)); return s ? mots(s) : []; }));
      expect([...a].filter((x) => !b.has(x) && !refaites.has(x)), nom).toEqual([]);
      const partout = (['Outils', 'Bêtes', 'Chasse'] as const).map((x) => { apres.page.ouvrir(e, x); if (apres.contenu().tous().some((y) => y.dataset['cle'] === 'rangee/a-faire')) apres.contenu().tous().find((y) => y.dataset['cle'] === 'rangee/a-faire')!.click(); return apres.contenu().tous().map((y) => `${y.balise === 'p' ? y.textContent : ''} ${y.getAttribute('aria-label') ?? ''}`).join(' '); }).join(' ');
      const v = lireRoyaume(e)!;
      for (const x of [...(v.outils?.familles.flatMap((f) => (f.outils.length ? f.outils.map((y) => y.nom) : [f.manque!])) ?? []), ...v.betes.flatMap((y) => [y.nom, y.phrase.replace(/\.$/, '')]), ...(v.peche ? ['Ligne à pêche', 'Collets', ...(v.peche.raison ? [v.peche.raison] : [])] : [])]) expect(partout, `${nom} : ${x}`).toContain(x);
    }
    // L'essai voit bien les morceaux du chapitre 3.
    const p = ouvrir(mine, 'Réserves', false);
    for (const t of ['Outils', 'Pêche et collets', 'Bêtes et charrettes', 'Filons connus', 'Où va quoi ?']) expect(p.contenu().tous().some((x) => x.balise === 'h2' && x.textContent === t), t).toBe(true);
    expect(p.contenu().textContent).toContain('Terre de côté');
  });
  it('les adresses d’avant ouvrent la bonne rubrique', () => {
    for (const [ecran, rubrique] of [['Réserves', 'Domaine'], ['Logements', 'Domaine'], ['Commerce', 'Argent'], ['Gens', 'Gens'], ['Aujourd’hui', 'Aujourd’hui']] as const) {
      const p = ouvrir(riche, ecran);
      expect(p.racine().tous().filter((x) => x.className === 'bi' && x.getAttribute('aria-pressed') === 'true').map((x) => x.textContent)).toEqual([rubrique]);
    }
  });
  it('ce qui est gris ne répond pas', () => {
    const p = ouvrir(ok(S.activerMetiers(riche)), 'Mon rang');
    for (const ecran of ['Aujourd’hui', 'Mon rang', 'Commerce'] as const) {
      p.page.ouvrir(p.etat(), ecran);
      const avant = p.racine().textContent;
      const gris = p.racine().tous().filter((x) => x.balise === 'button' && (x.className === 'ligne-r gris-r'));
      expect(gris.length, ecran).toBeGreaterThan(0);
      for (const b of gris) { expect(b.disabled).toBe(true); b.click(); }
      expect(p.racine().textContent).toBe(avant);
    }
  });
  it('« Ma famille » et « Chronique » répondent, même tout seul', () => {
    const p = ouvrir(ok(S.activerMetiers(riche)), 'Gens');
    nomDePage(p)!.click();
    p.toucher('Ma famille');
    expect(p.contenu().textContent).toMatch(/Toi/);
    expect(p.contenu().textContent).toMatch(/Qui te plaît/);
    p.page.ouvrir(p.etat(), 'Mon rang');
    nomDePage(p)!.click();
    p.toucher('Chronique');
    expect(p.contenu().textContent).toMatch(/An 1.*Tu arrives/);
  });
});

describe('la bulle des boutons du bas', () => {
  const lignes = (p: ReturnType<typeof ouvrir>): FauxElement[] => p.racine().tous().filter((x) => x.getAttribute('role') === 'menuitem');
  const bas = (p: ReturnType<typeof ouvrir>, nom: string): FauxElement => p.racine().tous().find((x) => x.className === 'bi' && x.textContent === nom)!;
  it('montre les pages de la rubrique, et rien ne change tant qu’on n’a pas choisi', () => {
    const p = ouvrir(riche, 'Réserves');
    const avant = p.contenu().textContent;
    p.toucher('Gens');
    expect(lignes(p).map((x) => x.textContent)).toEqual(['Mes gens', 'Métiers', 'Voisins', 'Ma famille']);
    expect(bas(p, 'Gens').getAttribute('aria-expanded')).toBe('true');
    expect(p.contenu().textContent).toBe(avant);
    // Un autre bouton passe à sa bulle ; le nom de la page ouvre celle où l'on est, et la page y est marquée.
    p.toucher('Argent');
    expect(lignes(p)[0]!.textContent).toBe('Commerce');
    nomDePage(p)!.click();
    expect(lignes(p).map((x) => x.textContent)).toEqual(['Réserves', 'Outils', 'Bêtes', 'Chasse', 'Maisons']);
    expect(lignes(p).filter((x) => x.getAttribute('aria-current') === 'page').map((x) => x.textContent)).toEqual(['Réserves']);
    expect(bas(p, 'Gens').getAttribute('aria-expanded')).toBe('false');
    p.toucher('Bêtes');
    expect(lignes(p)).toEqual([]);
    expect(nomDePage(p)!.textContent).toBe('Bêtes');
    expect(p.contenu().getAttribute('aria-label')).toBe('Bêtes');
  });
  it('le bouton de la rubrique où l’on est ramène à la carte, en Agir ; une bulle ouverte se referme d’abord', () => {
    for (const [ecran, nom] of [['Outils', 'Domaine'], ['Prêts', 'Argent'], ['Aujourd’hui', 'Aujourd’hui']] as const) {
      const p = ouvrir(riche, ecran);
      expect(bas(p, nom).getAttribute('aria-haspopup')).toBe(null);
      p.toucher('Gens');
      bas(p, nom).click();
      expect([lignes(p).length, p.menes]).toEqual([0, []]);
      bas(p, nom).click();
      expect(p.menes).toEqual(['agir']);
    }
    // Depuis un écran intérieur aussi.
    const p = ouvrir(riche, 'Gens');
    p.page.ouvrir(p.etat(), 'Gens', { ecran: 'salaire', id: S.gens(riche).find((g) => g.statut === 'solde')!.id });
    bas(p, 'Gens').click();
    expect(p.menes).toEqual(['agir']);
  });
  it('le même bouton, à côté, ou Retour la referment sans rien faire d’autre', () => {
    const p = ouvrir(riche, 'Outils');
    for (const fermer of [() => bas(p, 'Gens').click(), () => p.racine().tous().find((x) => x.className === 'voile-bulle')!.click(), () => void p.page.reculer()]) {
      bas(p, 'Gens').click();
      expect(lignes(p).length).toBe(4);
      fermer();
      expect(lignes(p)).toEqual([]);
      expect(nomDePage(p)!.textContent).toBe('Outils');
    }
  });
  it('le nom en haut de la page ouvre la même bulle ; « Aujourd’hui », qui est seule, n’en a pas', () => {
    const p = ouvrir(riche, 'Estime et réputation');
    expect(nomDePage(p)!.textContent).toBe('Réputation');
    nomDePage(p)!.click();
    expect(lignes(p).map((x) => x.textContent)).toEqual(['Rang', 'Niveaux', 'Réputation', 'Chronique']);
    p.toucher('Aujourd’hui');
    expect([lignes(p).length, nomDePage(p)]).toEqual([0, undefined]);
    expect(bas(p, 'Aujourd’hui').getAttribute('aria-haspopup')).toBe(null);
  });
  it('un point rouge, et sa raison pour la voix ; jamais sur les boutons du bas', () => {
    const p = ouvrir(valant(valant(riche, 9200), 8000));
    p.toucher('Mon rang');
    expect(lignes(p).map((x) => [x.textContent, x.getAttribute('aria-label'), !!x.querySelector('.point-r')])).toEqual([['Rang', 'Rang. Ta fortune baisse', true], ...['Niveaux', 'Réputation', 'Chronique'].map((x) => [x, null, false])]);
    expect(p.racine().tous().filter((x) => x.className === 'bi').some((x) => x.querySelector('.point-r'))).toBe(false);
  });
  it('chacun garde sa hauteur ; changer de rubrique repart du haut', () => {
    const p = ouvrir(riche, 'Réserves');
    const vers = (rubrique: string, nom: string): void => { if (bas(p, rubrique).getAttribute('aria-pressed') === 'true') nomDePage(p)!.click(); else p.toucher(rubrique); p.toucher(nom); };
    p.contenu().scrollTop = 340;
    vers('Domaine', 'Outils');
    expect(p.contenu().scrollTop).toBe(0);
    vers('Domaine', 'Réserves');
    expect(p.contenu().scrollTop).toBe(340);
    vers('Argent', 'Commerce');
    vers('Domaine', 'Réserves');
    expect(p.contenu().scrollTop).toBe(0);
  });
});

describe('mon rang', () => {
  it('dit les pièces qu’il manque, jamais un pourcentage', () => {
    const e = valant(riche, 9200);
    const v = S.lireRichesse(e)!;
    const texte = ouvrir(e, 'Mon rang').contenu().textContent;
    expect(direProchain(v, bref)).toBe(`Encore ${v.prochain!.manque} pièces pour être Manouvrier.`);
    expect(texte).toContain(direProchain(v, bref));
    expect(texte).toContain('Journalier');
    expect(texte).toContain('Gens de peu');
    expect(texte).not.toContain('%');
    for (const f of v.familles) expect(texte).toContain(f.nom);
  });
  it('chaque famille de l’avoir s’ouvre au toucher, puis se referme', () => {
    const p = ouvrir(valant(riche, 9200), 'Mon rang');
    for (const f of S.lireRichesse(p.etat())!.familles) {
      const ligne = (): FauxElement => p.contenu().tous().find((x) => x.dataset['cle'] === `rang/avoir/${f.id}`)!;
      const n = p.contenu().textContent.length;
      ligne().click();
      expect(ligne().getAttribute('aria-expanded')).toBe('true');
      expect(p.contenu().textContent.length).toBeGreaterThan(n);
      ligne().click();
      expect(p.contenu().textContent.length).toBe(n);
    }
  });
  it('« Ensuite » : le compte annoncé est celui de la liste', () => {
    for (const avoir of [9200, 14_000, 30_000]) {
      const p = ouvrir(valant(riche, avoir), 'Mon rang');
      const lignes = p.contenu().tous().filter((x) => x.dataset['cle']?.startsWith('rang/ensuite/'));
      const liste = lignes.reduce((n, x) => n + Number(x.tous().find((y) => y.balise === 'b')!.textContent), 0);
      expect(liste).toBeGreaterThan(0);
      expect(p.contenu().textContent).toMatch(new RegExp(`(^|\\D)${liste} choses? de ce niveau`));
      expect(p.contenu().textContent).not.toMatch(/à découvrir/);
    }
  });
  it('l’échelle s’arrête trois niveaux au-dessus de soi', () => {
    for (const n of [1, 4, 5, 12, 28, 30]) {
      const vus = echelleVisible(n).flatMap((r) => r.niveaux.map((x) => x.niveau));
      expect(vus).toEqual(Array.from({ length: Math.min(30, n + 3) }, (_, i) => Math.min(30, n + 3) - i));
    }
    expect(ouvrir(riche, 'Échelle').contenu().textContent).not.toContain('Manouvrier');
  });
  it('ce qu’un niveau ouvre, les fours et leurs rangements compris, sans rien d’éteint', () => {
    const tous = new Set<string>();
    for (let n = 1; n <= 30; n++) {
      const noms = [...ouvertPar(n).lots, ...parFamille(S.ouvertesAuNiveau(n))].flatMap((l) => l.noms);
      expect(noms.join()).not.toMatch(/mithril|runite|trône/i);
      for (const x of noms) tous.add(x.toLowerCase());
      expect(direOuvert(n), String(n)).toMatch(/^(|(Cela vient de s’ouvrir|C’est le bon moment pour) : .+\.)$/);
    }
    for (const x of ['bas fourneau', 'four de fondeur', 'puits de fortune', 'meule à charbon', 'écrin à gemmes']) expect([...tous], x).toContain(x);
  });
  it('sous le seuil : pourquoi, combien, et dans combien de jours', () => {
    const e = valant(valant(riche, 9200), 8000);
    const v = S.lireRichesse(e)!;
    const texte = ouvrir(e, 'Mon rang').contenu().textContent;
    expect(v.sousLeSeuil).not.toBeNull();
    expect(texte).toContain('Ta fortune baisse');
    expect(texte).toContain(`Il te manque ${bref(v.sousLeSeuil!.manque)} pièces pour rester Journalier. Sinon, dans ${v.sousLeSeuil!.joursAvantDeDescendre} jours`);
  });
  it('les grands nombres s’écrivent comme dans la barre du haut', () => {
    const p = ouvrir(valant(riche, 1_250_000), 'Mon rang');
    expect(p.contenu().textContent).toContain('1,2 M pièces');
    p.page.ouvrir(p.etat(), 'Aujourd’hui');
    expect(p.contenu().textContent).toContain('1,2 M');
  });
  it('sans niveaux, la page reste debout', () => {
    expect(ouvrir(village, 'Mon rang').contenu().textContent).toContain('Rien à montrer pour le moment.');
  });
});

describe('le rang proposé et la fête', () => {
  it('accepté depuis la page', () => {
    const p = ouvrir(ecrit(valant(riche, 14_000)), 'Mon rang');
    p.toucher('Lire sa lettre');
    expect(p.lues).toEqual(['lettre-rang']);
    p.toucher('J’accepte');
    expect(S.lireRichesse(p.etat())).toMatchObject({ rang: 2, niveau: 6, rangPropose: null });
    expect(p.dit()).toBe('C’est fait. Ton rang : Paysans libres.');
    expect(p.boutons('J’accepte')).toEqual([]);
  });
  it('refusé, et on dit quand il reviendra', () => {
    const p = ouvrir(ecrit(valant(riche, 14_000)), 'Mon rang');
    p.toucher('Plus tard');
    expect(S.lireRichesse(p.etat())).toMatchObject({ rang: 1, rangPropose: null, rangRefuse: { rang: 2, jours: 48 } });
    expect(p.dit()).toMatch(/dans un an/);
    expect(p.contenu().textContent).toMatch(/de nouveau dans 48 jours/);
  });
  it('la lettre porte les deux réponses ; sans branchement, elle dit où répondre ; une fois répondu, elle se relit seulement', () => {
    let e = ecrit(valant(riche, 14_000));
    const faire = (repondre: boolean) => {
      const l = creerVueLettre({ lue: () => {}, choisirTerrain: () => {}, ferme: () => {}, ...(repondre && { repondre: (c: Commande) => { const r = c(e); if (r.ok) e = r.etat; return r; } }) });
      expect(l.ouvrir(e, 'lettre-rang')).toBe(true);
      return l.element as unknown as FauxElement;
    };
    expect(faire(false).textContent).toMatch(/Pour répondre : Royaume, puis Mon rang/);
    const l = faire(true);
    const boutons = l.tous().filter((x) => x.balise === 'button');
    expect(boutons.map((x) => x.textContent)).toEqual(['Plus tard', 'J’accepte']);
    boutons[1]!.click();
    expect(e.simulation!.richesse!.rang).toBe(2);
    expect(faire(true).tous().filter((x) => x.balise === 'button').map((x) => x.textContent)).toEqual(['Refermer la lettre']);
  });
  it('c’est le joueur qui lance la fête ; sans vivres, on dit pourquoi', () => {
    const e = valant(riche, 9200);
    const p = ouvrir(e, 'Mon rang');
    expect(S.lireRichesse(e)!.feteDue).toMatchObject({ niveau: 4 });
    p.toucher('Donner la fête');
    expect(S.lireRichesse(p.etat())!.feteDue).toBeNull();
    expect(p.dit()).toMatch(/On fête ton niveau/);
    expect(p.boutons('Donner la fête')).toEqual([]);
    const vide = ouvrir(sim(e, { stocks: e.simulation!.stocks.map((x) => ({ ...x, contenu: {} })) }), 'Mon rang');
    vide.toucher('Donner la fête');
    expect(vide.dit()).toMatch(/Il faut de quoi manger/);
    expect(S.lireRichesse(vide.etat())!.feteDue).not.toBeNull();
  });
  it('seul au pays : un bon repas', () => {
    const seul = valant(ok(S.activerNiveaux(creerExemple('debut'))), 8000);
    const p = ouvrir(seul, 'Mon rang');
    p.toucher('M’offrir un bon repas');
    expect(p.dit()).toMatch(/un bon repas/);
  });
});

describe('les alertes de la richesse', () => {
  it('chacune porte le bouton qui fait la chose', () => {
    const alerte = (p: ReturnType<typeof ouvrir>, id: string): FauxElement | undefined => p.contenu().tous().find((x) => x.dataset['cle'] === `richesse/${id}`);
    const p = ouvrir(ecrit(valant(riche, 14_000)));
    expect(alerte(p, 'niveau:5')!.textContent).toBe('Voir');
    // Une seule ligne pour la lettre du rang : l'autre annonce mène à l'autre lettre, ou s'efface.
    const lire = p.contenu().tous().filter((x) => x.dataset['cle'] === 'lettre/lettre-rang');
    expect(lire).toHaveLength(1);
    lire[0]!.click();
    expect(p.lues).toEqual(['lettre-rang']);
    alerte(p, 'fete')!.click();
    expect(S.lireRichesse(p.etat())!.feteDue).toBeNull();
    alerte(p, 'niveau:5')!.click();
    expect(p.contenu().textContent).toContain('Ton avoir : ce qui compte');
    const bas = ouvrir(valant(valant(riche, 9200), 8000));
    expect(alerte(bas, 'sous_le_seuil')!.textContent).toBe('Voir');
  });
});

describe('les minéraux dans la page Réserves', () => {
  const titres = (c: FauxElement): string[] => c.tous().filter((x) => x.balise === 'h2').map((x) => x.textContent);
  const lignesDe = (c: FauxElement, titre: string): string[] => c.tous().find((x) => x.balise === 'section' && titres(x)[0] === titre)!.tous().filter((x) => x.className.startsWith('stock-r')).map((x) => x.textContent);
  it('les quatre rangements, chaque sorte sur sa ligne, une seule fois', () => {
    const e = avecMineraux(village);
    for (const niveaux of [false, true]) {
      const p = ouvrir(e, 'Réserves', niveaux);
      expect(lignesDe(p.contenu(), 'Parc à minerai')).toEqual(['Minerai de fer96', 'Minerai de cuivre48', 'Minerai d’étain21', 'Charbon14']);
      expect(lignesDe(p.contenu(), 'Appentis à charbon')).toEqual(['Charbon de bois72', 'Charbon31']);
      expect(lignesDe(p.contenu(), 'Râtelier à barres')).toHaveLength(4);
      expect(lignesDe(p.contenu(), 'Écrin à gemmes')).toHaveLength(4);
      const texte = p.contenu().textContent;
      expect(texte).toContain('179 sur 300');
      expect(titres(p.contenu())).toEqual(expect.arrayContaining(['Pierres à tailler', 'Filons, étage −1', 'Filons, étage −2']));
      expect(texte).toMatch(/17 morceaux bruts, il en faut 23 pour une pierre/);
      expect(texte).toMatch(/Il reste 119 sur 120/);
      // Avec sa section, un rangement n'est plus répété dans son lieu.
      // Les pastilles « Quantités à garder » nomment les lieux, pas ce qu'ils contiennent.
      const lieux = (c: ReturnType<typeof p.contenu>) => new Set(c.tous().filter((x) => x.className.includes('lieu-r')).flatMap((x) => x.tous()));
      expect(p.contenu().tous().filter((x) => x.balise === 'b' && x.textContent === 'Parc à minerai' && !lieux(p.contenu()).has(x))).toEqual([]);
      p.toucher('Voir ce qui se garde, et où');
      for (const t of ['Parc à minerai', 'Appentis à charbon', 'Râtelier à barres', 'Écrin à gemmes']) expect(p.contenu().tous().filter((x) => x.balise === 'b' && x.textContent === t && !lieux(p.contenu()).has(x)), t).toHaveLength(1);
    }
  });
  it('éteints, rien n’en parle ; allumés, « Tout montrer » nomme les dix ressources neuves', () => {
    const [avant, apres] = [lireRoyaume(village)!, lireRoyaume(avecMineraux(village))!];
    const neuves = (v: typeof avant, tout: boolean): string[] => parRubrique(v.reserves, tout, !!v.mineraux).flatMap((g) => g.lignes.map((l) => l.id)).filter((x) => MINERAUX_NEUFS.has(x));
    expect(avant.mineraux).toBeNull();
    expect(neuves(avant, true)).toEqual([]);
    expect(neuves(apres, false).sort()).toEqual(['charbon_bois', 'diamant_brut', 'lapis_brut', 'minerai_cuivre', 'minerai_etain', 'minerai_fer']);
    expect(neuves(apres, true).sort()).toEqual([...MINERAUX_NEUFS].sort());
    // D'où tout cela vient vraiment : la mine, les meules et les fours, plus les ateliers des prix.
    const dou = (id: string): string | undefined => parRubrique([], true, true).flatMap((g) => g.lignes).find((l) => l.id === id)?.ou;
    expect(Object.fromEntries(['briques', 'tuiles', 'chaux', 'charbon_bois', 'bronze', 'acier', 'cuivre', 'or', 'charbon', 'minerai_fer', 'minerai_plomb', 'diamant', 'bois', 'marbre'].map((x) => [x, dou(x)]))).toEqual({
      briques: 'Meule à briques', tuiles: 'Meule à briques', chaux: 'Meule à briques', charbon_bois: 'Meule à charbon', bronze: 'Four de fondeur', acier: 'Four de fondeur',
      cuivre: 'Minerai de cuivre fondu · Bas fourneau ou four de fondeur', or: 'Minerai d’or fondu · Four de fondeur', charbon: 'Mine, dès le premier étage', minerai_fer: 'Mine, dès le premier étage',
      minerai_plomb: 'Mine, dès l’étage −2 · Mineur', diamant: 'Diamant brut, à dégrossir · Orfèvre', bois: 'Forêt · Bûcheron', marbre: 'Montagne · Carrier',
    });
    for (const g of parRubrique([], true, true)) for (const l of g.lignes) expect(l.ou ?? '', l.nom).not.toMatch(/Four à |Fonderie/);
    expect(parRubrique([], true).flatMap((g) => g.lignes).find((l) => l.id === 'cuivre')!.ou).toBe('Montagne · Mineur');
    const p = ouvrir(village, 'Réserves', false);
    p.toucher('Tout montrer');
    expect(p.contenu().textContent).not.toMatch(/Minerai|Parc à minerai|Écrin|Charbon de bois|étage −/);
  });
});

describe('les métiers', () => {
  it('tous y sont, une seule fois ; les onze gris avec leur raison', () => {
    const v = S.lireMetiers(ok(S.activerMetiers(village)))!;
    const groupes = rangerMetiers(v.metiers);
    expect(groupes.flatMap((g) => g.metiers.map((m) => m.id)).sort()).toEqual(v.metiers.map((m) => m.id).sort());
    const gris = groupes.find((g) => g.gris)!;
    expect(gris.metiers).toHaveLength(11);
    expect(gris.metiers.every((m) => m.grise && m.raison)).toBe(true);
  });
});

describe('la marque de la triche', () => {
  it('se lit dans « Mon rang », et seulement si elle a servi', () => {
    const texte = (e: EtatJeu): string => mots(ouvrir(e, 'Mon rang').contenu()).join('\n');
    expect(texte(riche)).not.toMatch(/Triche/);
    const e = ok(S.donnerRessource(ok(S.reglerTriche(riche, { allumee: true })), 'pieces', 1));
    expect(texte(e)).toMatch(/p : Triche utilisée 1 fois/);
  });
});
