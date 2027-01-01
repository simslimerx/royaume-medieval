import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import { domaine, familles, jusqua, quandIlsAttendent } from '../../src/jeu/banc/domaine';
import { avecSim } from '../../src/jeu/banc/ferme';
import type { EtatJeu } from '../../src/jeu/contrat';
import type { Peintre } from '../../src/catalogue/peintre';
import { creerCarteFamille } from '../../src/jeu/interface/carteFamille';
import { pasDuPrix } from '../../src/jeu/interface/compteurPrix';
import { detailDe, modelesDe, motDe } from '../../src/jeu/interface/construire/modeles';
import { LOUER, VENDRE } from '../../src/jeu/interface/construire/sections';
import { tracerZone } from '../../src/jeu/interface/construire/zones';
import { brancherCarte } from '../../src/modele';
import * as S from '../../src/simulation';
import { type FauxElement, faussePage } from './faux-dom';
import { telephone } from './outils';

/** Louer et vendre une terre peinte, au doigt : le prix, la réponse, le rachat. */
vi.setConfig({ testTimeout: 120_000 });
let attend: EtatJeu;
beforeAll(() => {
  for (const [k, v] of Object.entries(faussePage())) vi.stubGlobal(k, v);
  brancherCarte(generateur, climatPour);
  S.lecturesSeveres(true);
  const e = quandIlsAttendent(domaine().e);
  attend = avecSim(e, { stocks: e.simulation!.stocks.filter((s) => s.genre !== 'sol'), familles: { ...e.simulation!.familles!, familles: familles(e).map((f) => ({ ...f, bourse: 500 })) } });
});
afterAll(() => void vi.unstubAllGlobals());
type Tel = ReturnType<typeof telephone>;
const etat = (t: Tel): EtatJeu => t.s.partie.etat;
const zone = (t: Tel, sorte: 'louer' | 'vendre'): S.Zone | undefined => S.lesZones(etat(t))!.find((z) => z.sorte === sorte);
/** Peint un carré de quatorze mètres sur le pré. */
const peindre = (t: Tel): void => {
  const { pre } = domaine();
  for (let y = 2; y <= 10; y += 4) { t.s.dictee.toucher(t.s.camera.versEcran({ x: pre.x + 2, y: pre.y + y })); const g = t.s.dictee.geste(t.s.camera.versEcran({ x: pre.x + 2, y: pre.y + y }))!; g.bouger(t.s.camera.versEcran({ x: pre.x + 10, y: pre.y + y })); g.finir?.(); }
};
const peinte = (sorte: 'louer' | 'vendre', prix?: number): Tel => {
  const t = telephone(attend);
  tracerZone(t.s, sorte);
  peindre(t);
  t.s.dictee.valider();
  if (prix !== undefined) t.s.dictee.fixerPrix(prix);
  t.s.dictee.valider();
  return t;
};
const dire = (e: FauxElement): string => (e.hidden ? '' : e.enfants.map((x) => (typeof x === 'string' ? x : dire(x))).join(' ')).replace(/[\s\u00a0\u202f]+/g, ' ').trim();
function carte(t: Tel) {
  t.s.changerOutil('agir');
  const c = creerCarteFamille(t.s, { poser: () => {}, oublier: () => {} } as unknown as Peintre);
  let quand = 0;
  const suivre = (): void => c.suivre((quand += 1000));
  t.s.familles.ouvrir(familles(etat(t))[0]!.id);
  suivre();
  const racine = c.element as unknown as FauxElement;
  return { texte: () => dire(racine), toucher(cle: string) { suivre(); const b = racine.tous().find((x) => x.dataset['cle'] === cle); if (!b || b.disabled) throw new Error(`rien à toucher : ${cle}`); b.click(); suivre(); } };
}

describe('peindre, puis le prix', () => {
  it('le prix conseillé est déjà mis ; on le change, on revient au pinceau sans rien perdre, et la zone le garde', () => {
    const t = telephone(attend);
    tracerZone(t.s, 'louer');
    peindre(t);
    expect(t.s.dictee.phrase()).toMatch(/Zone à louer, \d+\s?m²/);
    t.s.dictee.valider();
    const { conseille, auPlus } = t.s.dictee.terre!.prix!;
    expect(t.s.dictee.terre!.prix!.valeur).toBe(conseille);
    expect(t.s.dictee.phrase()).toContain(`Le jeu conseille ${conseille}`);
    // Le loyer n'est porté qu'à partir de ce rang : on le dit en le fixant.
    expect(t.s.dictee.phrase()).toContain('payé dès que tu seras paysan libre');
    expect(t.s.dictee.zone).toBe(false);
    t.s.dictee.fixerPrix(auPlus);
    expect(t.s.dictee.quitter()).toBe(true);
    expect(t.s.dictee.cases!.acceptees.length).toBeGreaterThan(50);
    t.s.dictee.valider();
    expect(t.s.dictee.terre!.prix!.valeur).toBe(auPlus);
    t.s.dictee.valider();
    expect(t.s.dictee.enCours).toBeNull();
    expect(zone(t, 'louer')).toMatchObject({ prix: auPlus });
  });
  it('la liste montre la zone, son prix et ce qui ne va pas ; on la repeint, on la retire', () => {
    const t = peinte('vendre');
    const l = modelesDe(t.s, VENDRE.quoi);
    expect(l.map((m) => m.nom.replace(/[\d\u00a0]+/g, '#'))).toEqual(['Nouvelle zone', 'Zone à vendre,# m²'.replace(' m²', 'm²').replace(',#', ', #')]);
    expect(motDe(VENDRE.quoi, l[1])).toBe('Peindre');
    expect(detailDe(t.s, VENDRE.quoi, l[1]!)).toMatchObject({ temps: expect.stringMatching(/^\d+ pièces$/) });
    tracerZone(t.s, 'vendre', zone(t, 'vendre')!.id);
    t.s.dictee.vider();
    t.s.dictee.valider();
    expect(zone(t, 'vendre')).toBeUndefined();
  });
  it('le compteur avance par pas qui suivent la somme', () => expect([10, 90, 400, 3000].map(pasDuPrix)).toEqual([1, 5, 10, 50]));
});
describe('la réponse, sur leur petite carte', () => {
  it('sans zone : Peindre ouvre Construire sur « À louer »', () => {
    const t = telephone(attend);
    const c = carte(t);
    expect(c.texte()).toMatch(/Ils veulent une terre .*Peins une zone à louer ou à vendre.* Refuser Peindre/);
    c.toucher('choisir-ou');
    expect(t.s.construire.liste?.case?.id).toBe(LOUER.id);
  });
  it('à louer : Proposer suffit, et la zone dit chez qui elle est', () => {
    const t = peinte('louer', 80);
    const c = carte(t);
    expect(c.texte()).toMatch(/Ils veulent louer ta terre \d+ m², loyer par an dès paysan libre\. Conseillé : 90 pièces\. Encore \d jours?\. S’ils refusent, ils s’en vont\. .*Chance qu’ils acceptent \d+ % Refuser Proposer/);
    const jauge = (): number => Number(/acceptent (\d+) %/.exec(c.texte())![1]);
    const avant = jauge();
    for (let i = 0; i < 20; i++) c.toucher('prix/plus');
    expect(jauge()).toBeLessThan(avant);
    for (let i = 0; i < 20; i++) c.toucher('prix/moins');
    expect(jauge()).toBe(avant);
    c.toucher('accepter');
    const [f] = familles(etat(t));
    expect(f).toMatchObject({ etape: 'emmenage', terre: { loyer: 80 } });
    const m = modelesDe(t.s, LOUER.quoi)[1]!;
    expect([m.nom.startsWith(`Louée aux ${f!.nom}`), m.acquis]).toEqual([true, true]);
  });
  it('à vendre : la question d’abord, puis le rachat au compteur', () => {
    const t = peinte('vendre');
    const c = carte(t);
    c.toucher('accepter');
    expect(c.texte()).toMatch(/Vendre cette terre \? Pour .* pièces\. S’ils acceptent, elle ne sera plus à toi Non Oui/);
    expect(familles(etat(t))[0]!.etape).toBe('attend');
    c.toucher('question/oui');
    expect(familles(etat(t))[0]!.terre).toMatchObject({ facon: 'vendue' });
    t.s.partie.vivre(jusqua(etat(t), (x) => !!familles(x)[0]!.compte, 24 * 40));
    t.s.familles.ouvrir(familles(etat(t))[0]!.id, true);
    const d = carte(t);
    t.s.familles.ouvrir(familles(etat(t))[0]!.id, true);
    d.toucher('infos');
    d.toucher('infos');
    d.toucher('racheter-terre');
    expect(d.texte()).toMatch(/Racheter leur terre Prix conseillé : .* pièces\..* Chance qu’ils acceptent \d+ % Plus tard Offrir/);
    d.toucher('rachat/oui');
    expect(d.texte()).toMatch(/Offrir .* pièces aux .* \?/);
    d.toucher('question/oui');
    expect(familles(etat(t))[0]).toMatchObject({ etape: 'installee', terre: { facon: 'maison' } });
    expect(zone(t, 'vendre')).toBeUndefined();
    // Ils louent maintenant : leur loyer se change au même endroit. Monter demande « Oui », baisser non.
    d.toucher('changer-loyer');
    expect(d.texte()).toMatch(/Changer leur loyer Aujourd’hui : \d+ pièces? par an/);
    d.toucher('prix/plus');
    d.toucher('loyer/oui');
    expect(d.texte()).toMatch(/Demander \d+ pièces par an \? Si les .* refusent, ils s’en vont Non Oui/);
    d.toucher('question/non');
    for (let i = 0; i < 3; i++) d.toucher('prix/moins');
    const avant = familles(etat(t))[0]!.terre!.loyer!;
    d.toucher('loyer/oui');
    expect(familles(etat(t))[0]!.terre!.loyer).toBeLessThan(avant);
  });
});
