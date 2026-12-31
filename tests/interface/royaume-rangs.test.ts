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
import { detailDe } from '../../src/jeu/interface/royaume/avoir';
import { couperAnnees, parAnnee } from '../../src/jeu/interface/royaume/chronique';
import { couperEffet, direPoints, motDeNote } from '../../src/jeu/interface/royaume/estime';
import { echelleVisible, largeurDeMarche } from '../../src/jeu/interface/royaume/niveaux';
import { direProchain, marchesDe, ouvertPar, parFamille } from '../../src/jeu/interface/royaume/rang';
import { type EcranRoyaume, ONGLETS_ROYAUME, cheminDe, rubriquesRoyaume } from '../../src/jeu/interface/royaume/rubriques';
import { MINERAUX_NEUFS, bref, lireRoyaume, parRubrique } from '../../src/jeu/interface/royaume/donnees';
import { brancherCarte, deserialiser } from '../../src/modele';
import * as S from '../../src/simulation';
import { motDeReputation } from '../../src/simulation/estime';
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
  /** Une rangée repliée, par son nom ; faux si elle n'y est pas. */
  const deplier = (cle: string): boolean => { const b = contenu().tous().find((e) => e.dataset['cle'] === `rangee/${cle}`); b?.click(); return !!b; };
  return { ...o, racine, contenu, boutons, deplier, etat: () => o.etat, lues: o.lues,
    toucher(texte: string) { const [b] = boutons(texte); if (!b) throw new Error(`Pas de bouton « ${texte} »`); b.click(); o.page.suivre(o.etat, Infinity); },
    dit: () => racine().tous().find((e) => e.className.startsWith('reponse-r'))!.textContent };
}
/** Le nom en haut de la page : il ouvre la bulle de la rubrique où l'on est. */
const nomDePage = (p: ReturnType<typeof ouvrir>): FauxElement | undefined => p.contenu().tous().find((x) => x.dataset['cle'] === 'nom-de-page');
const aFaire = (p: ReturnType<typeof ouvrir>): void => p.racine().tous().find((x) => x.dataset['cle'] === 'rangee/a-faire')!.click();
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
    expect(r.flatMap((x) => x.ecrans.flatMap((e) => [...(e.ecran ? [] : [e.nom]), ...(e.bientot ?? [])]))).toEqual(['Réputation', 'Chronique', 'Vassaux', 'Voisins', 'Ma famille', 'Lieux communs', 'Impôts', 'Prêts', 'Marché']);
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
        for (const t of x === 'Réserves' ? ['a-faire', 'rangements', 'garder', 'mine'] : []) if (p.deplier(t)) l.push(...mots(p.contenu()));
        return l;
      }));
      const a = lire(avant, ONGLETS_ROYAUME);
      const b = lire(apres, rubriquesRoyaume(true, true).flatMap((r) => r.ecrans.flatMap((x) => x.ecran ?? [])));
      expect(a.size, nom).toBeGreaterThan(80);
      // « Équipement » et « Bêtes » disent les mêmes choses autrement : on les cherche plus bas, une par une.
      const refaites = new Set(['Outils', 'Pêche et collets', 'Bêtes et charrettes'].flatMap((t) => { avant.page.ouvrir(e, 'Réserves'); const s = avant.contenu().tous().find((x) => x.balise === 'section' && x.tous().some((y) => y.balise === 'h2' && y.textContent === t)); return s ? mots(s) : []; }));
      expect([...a].filter((x) => !b.has(x) && !refaites.has(x)), nom).toEqual([]);
      const partout = (['Équipement', 'Bêtes', 'Chasse'] as const).map((x) => { apres.page.ouvrir(e, x); if (apres.contenu().tous().some((y) => y.dataset['cle'] === 'rangee/a-faire')) apres.contenu().tous().find((y) => y.dataset['cle'] === 'rangee/a-faire')!.click(); return apres.contenu().tous().map((y) => `${y.balise === 'p' ? y.textContent : ''} ${y.getAttribute('aria-label') ?? ''}`).join(' '); }).join(' ');
      const v = lireRoyaume(e)!;
      for (const x of [...(v.outils?.familles.flatMap((f) => (f.outils.length ? f.outils.map((y) => y.nom) : [f.manque!])) ?? []), ...v.betes.flatMap((y) => [y.nom, y.phrase.replace(/\.$/, '')]), ...(v.peche ? ['Ligne à pêche', 'Collets', ...(v.peche.raison ? [v.peche.raison] : [])] : [])]) expect(partout, `${nom} : ${x}`).toContain(x);
    }
    // L'essai voit bien les morceaux du chapitre 3.
    const p = ouvrir(mine, 'Réserves', false);
    for (const t of ['Outils', 'Pêche et collets', 'Bêtes et charrettes', 'Où et combien', 'Où va quoi ?']) expect(p.contenu().tous().some((x) => x.balise === 'h2' && x.textContent === t), t).toBe(true);
    expect(p.deplier('mine')).toBe(true);
    expect(p.contenu().textContent).toMatch(/Mine et pierres\d+ filons/);
    expect(p.contenu().textContent).toContain('PierreUn filon pauvreVoirFerUn filon pauvreVoir');
    expect(p.contenu().textContent).toContain('Terre de côtéDe quoi combler 40 m²');
  });
  it('les adresses d’avant ouvrent la bonne rubrique', () => {
    for (const [ecran, rubrique] of [['Réserves', 'Domaine'], ['Logements', 'Domaine'], ['Commerce', 'Argent'], ['Gens', 'Gens'], ['Aujourd’hui', 'Aujourd’hui']] as const) {
      const p = ouvrir(riche, ecran);
      expect(p.racine().tous().filter((x) => x.className === 'bi' && x.getAttribute('aria-pressed') === 'true').map((x) => x.textContent)).toEqual([rubrique]);
    }
  });
  it('ce qui est gris ne répond pas', () => {
    const p = ouvrir(ok(S.activerMetiers(riche)), 'Mon rang');
    // Plus aucune page n'a de rangée en gris ; « Vassaux » l'est dans la bulle.
    p.page.ouvrir(p.etat(), 'Mon rang');
    nomDePage(p)!.click();
    const vassaux = p.boutons('Vassaux')[0]!;
    expect(vassaux.disabled).toBe(true);
    vassaux.click();
    expect(p.contenu().getAttribute('aria-label')).toBe('Rang');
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
    expect(lignes(p).map((x) => x.textContent)).toEqual(['Réserves', 'Équipement', 'Bêtes', 'Chasse', 'Maisons']);
    expect(lignes(p).filter((x) => x.getAttribute('aria-current') === 'page').map((x) => x.textContent)).toEqual(['Réserves']);
    expect(bas(p, 'Gens').getAttribute('aria-expanded')).toBe('false');
    p.toucher('Bêtes');
    expect(lignes(p)).toEqual([]);
    expect(nomDePage(p)!.textContent).toBe('Bêtes');
    expect(p.contenu().getAttribute('aria-label')).toBe('Bêtes');
  });
  it('le bouton de la rubrique où l’on est ramène à la carte, en Agir ; une bulle ouverte se referme d’abord', () => {
    for (const [ecran, nom] of [['Équipement', 'Domaine'], ['Prêts', 'Argent'], ['Aujourd’hui', 'Aujourd’hui']] as const) {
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
    const p = ouvrir(riche, 'Équipement');
    for (const fermer of [() => bas(p, 'Gens').click(), () => p.racine().tous().find((x) => x.className === 'voile-bulle')!.click(), () => void p.page.reculer()]) {
      bas(p, 'Gens').click();
      expect(lignes(p).length).toBe(4);
      fermer();
      expect(lignes(p)).toEqual([]);
      expect(nomDePage(p)!.textContent).toBe('Équipement');
    }
  });
  it('le nom en haut de la page ouvre la même bulle ; « Aujourd’hui », qui est seule, n’en a pas', () => {
    const p = ouvrir(riche, 'Estime et réputation');
    expect(nomDePage(p)!.textContent).toBe('Réputation');
    nomDePage(p)!.click();
    expect(lignes(p).map((x) => x.textContent)).toEqual(['Rang', 'Niveaux', 'Réputation', 'Chronique', 'Vassaux']);
    p.toucher('Aujourd’hui');
    expect([lignes(p).length, nomDePage(p)]).toEqual([0, undefined]);
    expect(bas(p, 'Aujourd’hui').getAttribute('aria-haspopup')).toBe(null);
  });
  it('un point rouge, et sa raison pour la voix ; jamais sur les boutons du bas', () => {
    const p = ouvrir(valant(valant(riche, 9200), 8000));
    p.toucher('Mon rang');
    expect(lignes(p).map((x) => [x.textContent, x.getAttribute('aria-label'), !!x.querySelector('.point-r')])).toEqual([['Rang', 'Rang. 2 choses à faire', true], ...['Niveaux', 'Réputation', 'Chronique', 'Vassaux'].map((x) => [x, null, false])]);
    expect(p.racine().tous().filter((x) => x.className === 'bi').some((x) => x.querySelector('.point-r'))).toBe(false);
  });
  it('chacun garde sa hauteur ; changer de rubrique repart du haut', () => {
    const p = ouvrir(riche, 'Réserves');
    const vers = (rubrique: string, nom: string): void => { if (bas(p, rubrique).getAttribute('aria-pressed') === 'true') nomDePage(p)!.click(); else p.toucher(rubrique); p.toucher(nom); };
    p.contenu().scrollTop = 340;
    vers('Domaine', 'Équipement');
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
    expect(direProchain(v, bref)).toBe(`Encore ${v.prochain!.manque} pièces pour être Manouvrier`);
    expect(texte).toContain(direProchain(v, bref));
    expect(texte).toContain('Journalier');
    expect(texte).toContain('Gens de peu');
    expect(texte).not.toContain('%');
    for (const f of ['Maisons', 'Meubles', 'Terres', 'Bêtes', 'Réserves', 'Pièces']) expect(texte).toContain(f);
  });
  it('chaque famille de l’avoir s’ouvre au toucher, puis se referme', () => {
    const p = ouvrir(valant(riche, 9200), 'Mon rang');
    for (const f of S.lireRichesse(p.etat())!.familles) {
      const ligne = (): FauxElement => p.contenu().tous().find((x) => x.dataset['cle'] === f.id)!;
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
      const rangee = (): FauxElement => p.contenu().tous().find((x) => x.dataset['cle'] === 'rangee/ensuite')!;
      expect(rangee().textContent).toContain(`Ensuite : ${S.lireRichesse(p.etat())!.prochain!.nom}`);
      const annonce = Number(rangee().tous().find((x) => x.balise === 'span')!.textContent);
      rangee().click();
      const lignes = p.contenu().tous().filter((x) => x.className === 'ligne-r').flatMap((x) => / : (\d+)$/.exec(x.tous().find((y) => y.balise === 'b')!.textContent)?.[1] ?? []);
      expect(lignes.reduce((n, x) => n + Number(x), 0)).toBe(annonce);
      expect(annonce).toBeGreaterThan(0);
    }
  });
  it('l’escalier : deux marches avant, deux après, et jamais plus que ce que montrent les niveaux', () => {
    expect([1, 2, 3, 12, 28, 29, 30].map((n) => marchesDe(n).map((x) => x.niveau))).toEqual([[1, 2, 3, 4], [1, 2, 3, 4, 5], [1, 2, 3, 4, 5], [10, 11, 12, 13, 14], [26, 27, 28, 29, 30], [26, 27, 28, 29, 30], [26, 27, 28, 29, 30]]);
    const p = ouvrir(valant(riche, 9200), 'Mon rang');
    p.contenu().tous().find((x) => x.dataset['cle'] === 'rang/niveaux')!.click();
    expect(p.contenu().getAttribute('aria-label')).toBe('Niveaux');
  });
  it('ce que vaut chaque chose fait le total de sa case', () => {
    const endette = sim(riche, { prets: { liste: [{ id: 'pret-1', preteur: 'marchand', capital: 5000, prete: 5000, courus: 0, maj: riche.simulation!.pas, fin: riche.simulation!.pas + 14400, gages: [], delais: 0 }], demandes: [], livre: { recu: 5000, rendu: 0 } } });
    for (const [nom, e] of [['village', riche], ['mine', ok(S.activerNiveaux(mine))], ['dette', endette], ['neuf', ok(S.activerNiveaux(creerExemple('debut')))]] as const) {
      for (const f of S.lireRichesse(e)!.familles) {
        const { lignes, phrase } = detailDe(e, f.id);
        expect(phrase, `${nom} ${f.id}`).not.toBe('');
        if (lignes.length || f.id !== 'pieces') expect(lignes.reduce((n, x) => n + x.valeur, 0), `${nom} ${f.id} ${JSON.stringify(lignes)}`).toBe(f.valeur);
        expect(new Set(lignes.map((x) => x.titre)).size).toBe(lignes.length);
      }
    }
    // Des dettes plus grandes que la bourse : la case passe sous zéro, et dit pourquoi.
    const p = ouvrir(endette, 'Mon rang');
    p.contenu().tous().find((x) => x.dataset['cle'] === 'pieces')!.click();
    expect(p.contenu().textContent).toMatch(/Ta bourse.*Ta dette.*−5.000/);
  });
  it('plus de dettes que de pièces : la case le dit sans qu’on la touche', () => {
    const s = riche.simulation!;
    const e = sim(riche, { pieces: 60, prets: { liste: [{ id: 'pret-1', preteur: 'marchand', capital: 113, prete: 113, courus: 0, maj: s.pas, fin: s.pas + 6 * 1440, gages: [], delais: 0 }], demandes: [], livre: { recu: 113, rendu: 0 } } });
    const p = ouvrir(e, 'Mon rang');
    const bourse = p.contenu().tous().find((x) => x.dataset['cle'] === 'pieces')!;
    expect(bourse.textContent.replace(/[\u00a0\u202f]/g, ' ')).toBe('60Pièces, 113 dues');
    expect(bourse.getAttribute('aria-label')!.replace(/[\u00a0\u202f]/g, ' ')).toContain('60 pièces dans ta bourse, 113 dues');
    // Dans « Aujourd'hui », la dette a son bouton : il mène à Prêts.
    const jour = ouvrir(e);
    const voir = jour.contenu().tous().find((x) => x.dataset['cle']?.startsWith('pret/pret:'))!;
    expect(voir.textContent).toBe('Voir');
    voir.click();
    expect(jour.contenu().getAttribute('aria-label')).toBe('Prêts');
  });
  it('vingt-quatre maisons : les dix plus chères, puis le reste', () => {
    const h = riche.maisons[0]!;
    const ville: EtatJeu = { ...riche, maisons: Array.from({ length: 24 }, (_, i) => ({ ...h, id: `ville-${i}`, x: h.x + 20 * i })) };
    const sansBatis = sim(ville, { batis: undefined as never });
    const { lignes } = detailDe(sansBatis, 'maisons');
    expect(lignes.filter((x) => /^Maison/.test(x.titre))).toHaveLength(10);
    expect(lignes.some((x) => x.titre === 'Les 14 autres')).toBe(true);
    expect(lignes.reduce((n, x) => n + x.valeur, 0)).toBe(Math.round(S.avoirDe(sansBatis).familles.maisons));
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
    }
    for (const x of ['bas fourneau', 'four de fondeur', 'puits de fortune', 'meule à charbon', 'écrin à gemmes']) expect([...tous], x).toContain(x);
  });
  it('sous le seuil : pourquoi, combien, et dans combien de jours', () => {
    const e = valant(valant(riche, 9200), 8000);
    const v = S.lireRichesse(e)!;
    const texte = ouvrir(e, 'Mon rang').contenu().textContent;
    expect(v.sousLeSeuil).not.toBeNull();
    expect(texte).toContain(`Il te manque ${bref(v.sousLeSeuil!.manque)} pièces pour le rester`);
    const p = ouvrir(e, 'Mon rang');
    expect(p.contenu().textContent).not.toContain('Ta fortune baisse');
    aFaire(p);
    const dit = p.contenu().textContent;
    expect(dit).toContain('Ta fortune baisse');
    expect(dit).toContain(`Tu descends d’un niveau dans ${v.sousLeSeuil!.joursAvantDeDescendre} jours`);
    expect(dit).toContain(`Il te manque ${bref(v.sousLeSeuil!.manque)} pièces pour rester Journalier`);
    // Ses pièces sont parties : « Voir » mène au marchand.
    expect(v.sousLeSeuil!.quoi).toBe('pieces');
    expect(dit).toContain('Tes pièces sont parties');
    p.toucher('Voir');
    expect(p.contenu().getAttribute('aria-label')).toBe('Commerce');
  });
  it('les grands nombres s’écrivent comme dans la barre du haut', () => {
    const p = ouvrir(valant(riche, 1_250_000), 'Mon rang');
    expect(p.contenu().textContent).toContain('1,2 M pièces');
  });
  it('sans niveaux, la page reste debout', () => {
    expect(ouvrir(village, 'Mon rang').contenu().textContent).toContain('Rien à montrer pour le moment.');
  });
});

describe('le rang proposé et la fête', () => {
  it('accepté depuis la page', () => {
    const p = ouvrir(ecrit(valant(riche, 14_000)), 'Mon rang');
    aFaire(p);
    p.toucher('Lire');
    expect(p.lues).toEqual(['lettre-rang']);
    p.toucher('J’accepte');
    expect(S.lireRichesse(p.etat())).toMatchObject({ rang: 2, niveau: 6, rangPropose: null });
    expect(p.dit()).toBe('C’est fait. Ton rang : Paysans libres.');
    expect(p.boutons('J’accepte')).toEqual([]);
  });
  it('refusé, et on dit quand il reviendra', () => {
    const p = ouvrir(ecrit(valant(riche, 14_000)), 'Mon rang');
    aFaire(p);
    p.toucher('Plus tard');
    expect(S.lireRichesse(p.etat())).toMatchObject({ rang: 1, rangPropose: null, rangRefuse: { rang: 2, jours: 48 } });
    expect(p.dit()).toMatch(/dans un an/);
    expect(p.contenu().textContent).toMatch(/Il te le proposera dans 48.jours/);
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
    expect(boutons.map((x) => x.textContent)).toEqual(['Lire la lettre', 'Plus tard', 'J’accepte']);
    // Le texte est replié ; « Lire la lettre » le montre sans rien répondre.
    const texte = l.tous().find((x) => x.className === 'texte-lettre')!;
    expect(texte.hidden).toBe(true);
    boutons[0]!.click();
    expect([texte.hidden, boutons[0]!.getAttribute('aria-expanded'), e.simulation!.richesse!.rang]).toEqual([false, 'true', 1]);
    boutons[2]!.click();
    expect(e.simulation!.richesse!.rang).toBe(2);
    expect(faire(true).tous().filter((x) => x.balise === 'button').map((x) => x.textContent)).toEqual(['Lire la lettre', 'Refermer']);
  });
  it('c’est le joueur qui lance la fête ; sans vivres, on dit pourquoi', () => {
    const e = valant(riche, 9200);
    const p = ouvrir(e, 'Mon rang');
    expect(S.lireRichesse(e)!.feteDue).toMatchObject({ niveau: 4 });
    aFaire(p);
    // Ce que la fête mange est écrit sous le bouton avant de le toucher, et c'est ce qui part.
    const cout = p.contenu().tous().find((x) => x.className === 'cout-std')!;
    expect(cout.textContent).toMatch(/^Fêter\d+ \S+/);
    const reste = (x: EtatJeu): number => Object.values(S.inventaire(x)).reduce((n, q) => n + q, 0);
    const avant = reste(p.etat());
    p.toucher('Fêter');
    expect(Math.abs(avant - reste(p.etat()) - Number(/\d+/.exec(cout.textContent)![0]))).toBeLessThan(3);
    expect(S.lireRichesse(p.etat())!.feteDue).toBeNull();
    expect(p.dit()).toMatch(/On fête ton niveau/);
    expect(p.boutons('Fêter')).toEqual([]);
    const vide = ouvrir(sim(e, { stocks: e.simulation!.stocks.map((x) => ({ ...x, contenu: {} })) }), 'Mon rang');
    aFaire(vide);
    expect(vide.boutons('Fêter').map((b) => b.disabled)).toEqual([true]);
    expect(vide.contenu().textContent).toMatch(/Il faut de quoi manger/);
    // « Aujourd'hui » le dit pareil.
    const jour = ouvrir(vide.etat());
    expect(jour.boutons('Fêter').map((b) => b.disabled)).toEqual([true]);
    expect(jour.contenu().textContent).toMatch(/Il faut de quoi manger/);
    expect(S.lireRichesse(vide.etat())!.feteDue).not.toBeNull();
  });
  it('une fête qui prend plus de la moitié des vivres demande « Oui », dans Rang comme dans Aujourd’hui', () => {
    const e = valant(riche, 9200);
    const reserve = (n: number): EtatJeu => { const [un, ...l] = e.simulation!.stocks.filter((x) => x.genre !== 'foyer'); return sim(e, { stocks: [{ ...un!, contenu: { pain: n } }, ...l.map((x) => ({ ...x, contenu: {} }))] }); };
    const pains = (x: EtatJeu): number => S.inventaire(x).pain ?? 0;
    const pris = (() => { const x = reserve(1000); return 1000 - pains(ok(S.lancerFete(x))); })();
    const [juste, large] = [reserve(pris * 1.5), reserve(pris * 2.5)];
    for (const [ecran, cle] of [['Mon rang', 'rang/fete'], ['Aujourd’hui', 'richesse/fete']] as const) {
      const ici = (x: EtatJeu) => {
        const p = ouvrir(x, ecran);
        if (ecran === 'Mon rang') aFaire(p);
        const touche = (c: string): FauxElement | undefined => p.contenu().tous().find((y) => y.dataset['cle'] === c);
        touche(cle)!.click();
        p.page.suivre(p.etat(), Infinity);
        return { p, touche };
      };
      const { p, touche } = ici(juste);
      expect(S.lireRichesse(p.etat())!.feteDue).not.toBeNull();
      expect(p.contenu().textContent.replace(/[\u00a0\u202f]/g, ' ')).toContain('Ce repas prend plus de la moitié de tes vivres');
      touche(`oui/${cle}`)!.click();
      expect(S.lireRichesse(p.etat())!.feteDue).toBeNull();
      // Assez de vivres : au premier toucher.
      expect(S.lireRichesse(ici(large).p.etat())!.feteDue).toBeNull();
    }
  });
  it('seul au pays : un bon repas', () => {
    const seul = valant(ok(S.activerNiveaux(creerExemple('debut'))), 8000);
    const p = ouvrir(seul, 'Mon rang');
    aFaire(p);
    p.toucher('Fêter');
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
    expect(p.contenu().textContent).toContain('Ton avoir : ');
    const bas = ouvrir(valant(valant(riche, 9200), 8000));
    expect(alerte(bas, 'sous_le_seuil')!.textContent).toBe('Voir');
  });
});

describe('les minéraux dans la page Réserves', () => {
  /** La ligne d'un rangement, d'un filon ou d'une pierre, par son nom. */
  const ligne = (p: ReturnType<typeof ouvrir>, titre: string): string[] => p.contenu().tous().filter((x) => x.className.startsWith('ligne-r') && x.tous().some((y) => y.balise === 'b' && y.textContent === titre)).map((x) => x.textContent);
  it('les quatre rangements, une ligne chacun avec chaque sorte ; la mine et les pierres dans leur rangée', () => {
    const e = avecMineraux(village);
    for (const niveaux of [false, true]) {
      const p = ouvrir(e, 'Réserves', niveaux);
      p.deplier('rangements');
      expect(ligne(p, 'Parc à minerai')).toEqual(['Parc à mineraiMinerai de fer 96 · Minerai de cuivre 48 · Minerai d’étain 21 · Charbon 14179/300Voir']);
      expect(ligne(p, 'Appentis à charbon')).toHaveLength(1);
      expect(ligne(p, 'Appentis à charbon')[0]).toContain('Charbon de bois 72 · Charbon 31');
      for (const t of ['Râtelier à barres', 'Écrin à gemmes']) { const [l, ...autres] = p.contenu().tous().filter((x) => x.className.startsWith('ligne-r') && x.textContent.startsWith(t)).map((x) => x.textContent); expect(autres, t).toEqual([]); expect(l!.split(' · '), t).toHaveLength(4); }
      p.deplier('rangements');
      p.deplier('mine');
      const texte = p.contenu().textContent;
      expect(texte).toMatch(/étage −1[\s\S]*étage −2[\s\S]*à tailler/);
      expect(texte).toMatch(/17 morceaux bruts, il en faut 23 pour une pierre/);
      expect(texte).toMatch(/Il reste 119 sur 120/);
      p.deplier('mine');
      p.toucher('Voir ce qui se garde, et où');
      for (const t of ['Parc à minerai', 'Appentis à charbon', 'Râtelier à barres', 'Écrin à gemmes']) expect(ligne(p, t), t).toHaveLength(1);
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
      briques: 'Meule à briques', tuiles: 'Meule à briques', chaux: 'Meule à briques, ou achetée au marchand ambulant', charbon_bois: 'Meule à charbon', bronze: 'Four de fondeur', acier: 'Four de fondeur',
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

describe('la page Niveaux', () => {
  it('assez riche, mais le rang attend : la phrase de Rang, avec la raison', () => {
    const e = valant(ecrit(valant(riche, 9950)), 14000);
    const refuse = ok(S.refuserRang(e));
    for (const [x, attendu] of [[e, /Assez riche pour être Métayer.*réponds au seigneur/], [refuse, /Assez riche pour être Métayer, mais tu as dit/]] as const) expect(ouvrir(x, 'Échelle').contenu().textContent.replace(/\s/g, ' ')).toMatch(attendu);
    expect(ouvrir(refuse, 'Mon rang').contenu().textContent.replace(/\s/g, ' ')).toMatch(/Il te le proposera dans \d+ jours/);
  });
  const marches = (p: ReturnType<typeof ouvrir>): FauxElement[] => p.contenu().tous().filter((x) => x.getAttribute('role') === 'listitem');
  it('toi sur ta marche, avec ton avoir ; les suivantes en pointillé, de plus en plus longues en montant', () => {
    const p = ouvrir(valant(riche, 9200), 'Échelle');
    const l = marches(p);
    expect(l.map((x) => x.tous().find((y) => y.balise === 'b')!.textContent)).toEqual(['Paysan', 'Métayer', 'Manouvrier', 'Journalier', 'Glaneur', 'Vagabond', 'Quêteux']);
    expect(l.map((x) => x.className)).toEqual(['apres-marche', 'apres-marche', 'apres-marche', 'toi-marche', '', '', '']);
    expect(l.filter((x) => /Toi, /.test(x.textContent))).toHaveLength(1);
    expect(l[3]!.textContent).toContain(`Toi, ${bref(S.lireRichesse(p.etat())!.avoir)} pièces`);
    expect(p.contenu().textContent.replace(/\s/g, ' ')).toMatch(/Journalier, niveau 4.*Ensuite, Manouvrier : 9 900 pièces.*La suite se découvre en montant\./);
    for (const [n, haut] of [[1, 4], [30, 30]] as const) {
      const w = Array.from({ length: haut }, (_, i) => largeurDeMarche(i + 1, haut));
      expect(w.every((x, i) => x > (w[i - 1] ?? 58) && x <= 100), String(n)).toBe(true);
      expect(w.at(-1)).toBe(100);
    }
  });
  it('tout en haut : trente marches, et plus rien à découvrir', () => {
    const p = ouvrir(sim(riche, { richesse: { ...riche.simulation!.richesse!, rang: 6, niveau: 30 } }), 'Échelle');
    expect(marches(p)).toHaveLength(30);
    expect(p.contenu().textContent).toContain('Tu es tout en haut');
    expect(p.contenu().textContent).not.toContain('La suite se découvre');
  });
});

describe('la page Réputation', () => {
  it('les mots, les points et les effets', () => {
    expect([100, 75, 74, 55, 54, 45, 44, 25, 24, 0].map(motDeNote)).toEqual(['Très bonne', 'Très bonne', 'Bonne', 'Bonne', 'Ordinaire', 'Ordinaire', 'Mauvaise', 'Mauvaise', 'Très mauvaise', 'Très mauvaise']);
    expect([{ points: 7, parSaison: true as const }, { points: -2, parSaison: true as const }, { points: 4, jours: 6 }, { points: 0.5, jours: 0 }, { points: -12, jours: 1 }].map((x) => direPoints({ quoi: '', ...x }))).toEqual(['+7 par saison', '−2 par saison', '+4, il y a 6 jours', '+0,5, aujourd’hui', '−12, hier']);
    const memes = { tres_mauvaise: 'Très mauvaise', mauvaise: 'Mauvaise', ordinaire: 'Ordinaire', bonne: 'Bonne', tres_bonne: 'Très bonne' };
    for (let n = 0; n <= 100; n++) expect(memes[motDeReputation(n)], String(n)).toBe(motDeNote(n));
    expect(couperEffet('Les familles viennent plus vite : 9 % de plus.')).toEqual({ titre: 'Les familles viennent plus vite', sous: '9 % de plus' });
    expect(couperEffet('Le marchand saute certains passages.')).toEqual({ titre: 'Le marchand saute certains passages' });
  });
  const avecVillage = (estime: number, reputation: number, journal: S.EtatVillage['journal']): EtatJeu => sim(riche, { familles: { ...(riche.simulation!.familles ?? { familles: [], refus: {} } as never), village: { estime, reputation, parties: 0, journal, livre: {} as never } } });
  it('deux notes nommées à part, chacune ses causes ; sans famille, l’estime dit quand elle bougera', () => {
    const { pas } = riche.simulation!;
    const p = ouvrir(avecVillage(59, 30, [{ pas: pas - 3 * 1440, quoi: 'depart', reputation: -12, nom: 'Petit' }, { pas, quoi: 'don', reputation: 2, nom: 'Caron' }]), 'Estime et réputation');
    const [estime, reputation, effets] = p.contenu().tous().filter((x) => x.balise === 'section').map((x) => x.textContent.replace(/\s/g, ' '));
    expect(estime).toMatch(/^EstimeBonneCeux qui vivent chez toi.*59.*Rien ne la fait bouger.*Elle bougera quand une famille vivra chez toi/);
    expect(estime).not.toMatch(/Petit|au loin/);
    expect(reputation).toMatch(/^RéputationMauvaise.*Ce qu’on dit au loin30On dit du mal de toi dans le pays : peu de gens viendront avant 2 ans\.Tu as nourri les Caron\+2, aujourd’hui.*Les Petit sont partis−12, il y a 3 jours/);
    expect(effets).toMatch(/^Ce que cela changeLes familles viennent moins\d+ % de moins/);
    const voix = p.contenu().tous().flatMap((x) => (x.balise === 'strong' ? [x.getAttribute('aria-label')] : []));
    expect(voix).toEqual(['Estime : 59 sur 100. 50 est ordinaire', 'Réputation : 30 sur 100. 50 est ordinaire']);
  });
});

describe('la page Chronique', () => {
  const an = 48 * 1440;
  const vieille = (): EtatJeu => {
    const e: EtatJeu = { ...riche, horloge: { ...riche.horloge, jour: 3 * 48 + 5 } };
    const pas = 3 * an + 5 * 1440;
    return sim(e, { pas, lignee: { enfants: [], nes: 0, livre: [{ pas: 1.5 * an, quoi: 'mariage', nom: 'Alix' }, { pas: 1.7 * an, quoi: 'fin', nom: 'Rose', n: 71 }, ...Array.from({ length: 70 }, (_, i) => ({ pas: 3 * an + i, quoi: 'naissance' as const, nom: `Enfant ${i}` }))] } });
  };
  const rangee = (p: ReturnType<typeof ouvrir>, n: number): FauxElement => p.contenu().tous().find((x) => x.dataset['cle'] === `rangee/maison/${n}`)!;
  it('une rangée par année, la dernière ouverte, plusieurs à la fois ; soixante moments, puis plus loin', () => {
    const p = ouvrir(vieille(), 'Chronique');
    expect(p.contenu().tous().filter((x) => x.className === 'rangee-r').map((x) => x.getAttribute('aria-expanded'))[0]).toBe('true');
    expect(p.contenu().textContent).toContain('Naissance d’Enfant 69');
    expect(p.contenu().textContent).not.toContain('Naissance d’Enfant 9');
    p.toucher('Plus loin dans le passé (10)');
    expect(p.contenu().textContent).toContain('Naissance d’Enfant 9');
    expect(p.contenu().textContent).not.toContain('Tu épouses Alix');
    rangee(p, 2).click();
    expect(p.contenu().textContent).toMatch(/Enfant 69.*Rose s’éteint paisiblement.*Tu épouses Alix/);
  });
  it('deux colonnes sur ordinateur : la plus récente d’abord, aucune année coupée, et rien ne saute quand on replie', () => {
    expect([[], [5], [3, 5, 6], [90, ...Array<number>(61).fill(9)], Array<number>(40).fill(1)].map(couperAnnees)).toEqual([0, 1, 1, 7, 20]);
    const p = ouvrir(vieille(), 'Chronique');
    const colonnes = (): string[][] => p.contenu().tous().filter((x) => x.className === 'cadre-r rangees-r').map((x) => x.tous().filter((y) => y.className === 'rangee-r').map((y) => y.dataset['cle']!));
    const avant = colonnes();
    expect(avant).toHaveLength(2);
    expect(avant.flat()).toEqual(['rangee/maison/4', 'rangee/maison/2', 'rangee/maison/1']);
    rangee(p, 4).click();
    rangee(p, 1).click();
    expect(colonnes()).toEqual(avant);
  });
  it('les années vides ne se montrent pas, et rien encore se dit', () => {
    expect(parAnnee([]).length).toBe(0);
    const p = ouvrir(vieille(), 'Chronique');
    expect(p.contenu().textContent).not.toContain('An 3');
    p.toucher('Le village');
    expect(p.contenu().textContent).toContain('Rien encoreCela s’écrira tout seul');
  });
});
