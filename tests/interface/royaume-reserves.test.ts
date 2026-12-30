import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Peintre } from '../../src/catalogue/peintre';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { avecMineraux, creerExemple } from '../../src/jeu/interface/royaume/exemple';
import { lireRoyaume } from '../../src/jeu/interface/royaume/donnees';
import { creerPageRoyaume } from '../../src/jeu/interface/royaume/page';
import { brancherCarte } from '../../src/modele';
import * as S from '../../src/simulation';
import { type FauxElement, faussePage } from './faux-dom';

/** La page « Réserves » : ce qui presse, les cases et ce qu'elles ouvrent. */
let village: EtatJeu;
beforeAll(() => {
  for (const [k, v] of Object.entries(faussePage())) vi.stubGlobal(k, v);
  brancherCarte(generateur, climatPour);
  village = avecMineraux(creerExemple('village'));
}, 60_000);
afterAll(() => void vi.unstubAllGlobals());

function ouvrir(depart: EtatJeu) {
  const o = { etat: depart, menes: [] as string[], montres: 0 };
  const page = creerPageRoyaume({ poser: () => {}, oublier: () => {} } as unknown as Peintre, { niveaux: true, metiers: true, ferme: () => {}, montrer: () => void o.montres++, mener: (ou) => void o.menes.push(ou), lire: () => {}, agir: (c) => { const r = c(o.etat); if (r.ok) o.etat = r.etat; return r; } });
  page.ouvrir(o.etat, 'Réserves');
  const contenu = (): FauxElement => (page.element as unknown as FauxElement).tous().find((e) => e.className === 'contenu')!;
  const de = (cle: string): FauxElement | undefined => contenu().tous().find((e) => e.dataset['cle'] === cle);
  const detail = (): string => contenu().tous().find((e) => e.className === 'cadre-r detail-std')?.textContent ?? '';
  return { o, relire: () => page.suivre(o.etat, Infinity), voir: () => contenu().tous().find((e) => /^reserve\/fer\//.test(e.dataset['cle'] ?? ''))!.click(), texte: () => contenu().textContent, de, detail, toucher(cle: string) { const b = de(cle); if (!b) throw new Error(`Pas de « ${cle} »`); b.click(); page.suivre(o.etat, Infinity); } };
}
/** Le même village, le premier bûcher rempli jusqu’au bord. */
const plein = (e: EtatJeu): EtatJeu => {
  const s = S.stocks(e).find((x) => x.capacite && !x.baluchon && x.contenu.bois)!;
  return { ...e, simulation: { ...e.simulation!, stocks: e.simulation!.stocks.map((x) => (x.id === s.id ? { ...x, contenu: { bois: s.capacite! } } : x)) } };
};

describe('« À faire »', () => {
  it('un rangement plein : son nom, et « Poser » mène aux abris', () => {
    const p = ouvrir(plein(village));
    expect(p.de('a-faire/plein')).toBeUndefined();
    p.toucher('rangee/a-faire');
    expect(p.texte()).toMatch(/Plein : [a-zûâ ]+Pose un autre rangement/);
    p.toucher('a-faire/plein');
    expect(p.o.menes).toEqual(['abris']);
  });
  it('ce qui se gâte dans douze jours ou moins : ce qu’il lui reste ; « Ranger », ou « Poser » quand il manque le bon rangement', () => {
    const parTerre = (contenu: Record<string, number>): EtatJeu => { const ici = village.simulation!.stocks.find((x) => x.baluchon)!; return { ...village, simulation: { ...village.simulation!, stocks: [...village.simulation!.stocks, { id: 'sol-900', genre: 'sol', x: ici.x + 4, y: ici.y + 4, contenu } as NonNullable<EtatJeu['simulation']>['stocks'][number]] } }; };
    // La paille tient un an dehors : elle ne presse pas.
    const calme = ouvrir(village);
    expect(lireRoyaume(village)!.garde!.perd.map((x) => x.nom)).toContain('Paille');
    calme.toucher('rangee/a-faire');
    expect(calme.texte()).not.toContain('Paille\u00a0: encore');
    const e = parTerre({ poisson: 6 });
    const perd = lireRoyaume(e)!.garde!.perd.find((x) => x.ressource === 'poisson')!;
    const p = ouvrir(e);
    p.toucher('rangee/a-faire');
    expect(p.texte()).toMatch(/Poisson\s: encore \d+ jours/);
    const b = p.de('a-faire/perd/poisson')!;
    const sansPlace = !!perd.conseil && !perd.conseil.deja;
    expect(b.textContent).toBe(sansPlace ? 'Poser' : 'Ranger');
    b.click();
    if (sansPlace) expect(p.o.menes).toHaveLength(1);
    else expect(p.o.etat.simulation!.personnes[0]!.ordres.length).toBeGreaterThan(e.simulation!.personnes[0]!.ordres.length);
  });
});

describe('les cases', () => {
  it('en toucher une dit où elle est ; une seule ouverte à la fois', () => {
    const p = ouvrir(village);
    p.toucher('reserve/fer');
    expect(p.detail()).toMatch(/Râtelier à barres[\s\S]*Voir/);
    p.toucher('reserve/bois');
    expect(p.detail()).not.toContain('Râtelier à barres');
    p.toucher('reserve/bois');
    expect(p.detail()).toBe('');
  });
  it('ce qui manque : « 16 / 120 », puis combien et où est le chantier', () => {
    const l = lireRoyaume(village)!.reserves.find((x) => x.manque && x.pour)!;
    const p = ouvrir(village);
    expect(p.de(`reserve/${l.id}`)!.getAttribute('aria-label')).toContain(`${l.quantite} sur ${l.quantite + l.manque!}, il en manque ${l.manque}`);
    p.toucher(`reserve/${l.id}`);
    expect(p.detail()).toMatch(new RegExp(`^Il en manque ${l.manque}Pour tes chantiers, il en faut ${l.quantite + l.manque!}Voir`));
    p.toucher(`manque/${l.id}`);
    expect(p.o.montres).toBe(1);
  });
  it('« Voir » mène encore quelque part quand la page s’est relue sans rien changer', () => {
    const p = ouvrir(village);
    p.toucher('reserve/fer');
    p.relire();
    p.relire();
    p.voir();
    expect(p.o.montres).toBe(1);
  });
  it('une case pâle dit d’où cela vient', () => {
    const p = ouvrir(village);
    expect(p.de('reserve/verre')).toBeUndefined();
    p.toucher('toutes');
    p.toucher('reserve/verre');
    expect(p.detail()).toMatch(/^D’où cela vient.+/);
  });
});
