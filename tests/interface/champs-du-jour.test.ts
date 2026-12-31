import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Peintre } from '../../src/catalogue/peintre';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { lireRoyaume } from '../../src/jeu/interface/royaume/donnees';
import { creerExemple } from '../../src/jeu/interface/royaume/exemple';
import { creerPageRoyaume } from '../../src/jeu/interface/royaume/page';
import { brancherCarte } from '../../src/modele';
import { champs } from '../../src/simulation';
import type { Parcelle } from '../../src/simulation/contrat';
import { type FauxElement, faussePage } from './faux-dom';

const peintre = { poser: () => {}, oublier: () => {} } as unknown as Peintre;
let village: EtatJeu;
beforeAll(() => {
  for (const [k, v] of Object.entries(faussePage())) vi.stubGlobal(k, v);
  brancherCarte(generateur, climatPour);
  village = creerExemple('village');
}, 120_000);
afterAll(() => void vi.unstubAllGlobals());

const POUSSE = { phase: 'pousse', culture: 'raves', croissance: 0.4, herbes: 0, fait: 0, soin: 1, graines: 0 } as const;
/** Le village avec ces champs-là seulement, au printemps. */
const avec = (...l: Partial<Parcelle>[]): EtatJeu => {
  const s = village.simulation!;
  const modele = s.parcelles.find((p) => p.exterieurId === undefined)!;
  return { ...village, simulation: { ...s, parcelles: l.map((x, i) => ({ ...modele, ...POUSSE, depuis: s.pas - 3 * 1440, x: modele.x + 30 * i, ...x, id: `essai-${i}` })) } };
};
const ouvrir = (e: EtatJeu) => {
  const page = creerPageRoyaume(peintre, { niveaux: true, metiers: true, ferme: () => {}, montrer: () => {}, mener: () => {}, lire: () => {}, agir: () => null } as unknown as Parameters<typeof creerPageRoyaume>[1]);
  page.ouvrir(e, 'Aujourd’hui');
  const tous = (): FauxElement[] => (page.element as unknown as FauxElement).tous();
  const rangee = (cle: string) => tous().find((x) => x.dataset['cle'] === `rangee/${cle}`);
  const voir = (): string[] => tous().flatMap((x) => (x.dataset['cle']?.startsWith('ouvrage/essai-') ? [x.dataset['cle']] : []));
  return { page, tous, rangee, voir, texte: () => tous().filter((x) => x.balise === 'p').map((x) => x.textContent).join('\n') };
};

describe('« Aujourd’hui » et les champs', () => {
  it('sans champ, aucune ligne n’en parle', () => {
    const v = lireRoyaume(avec())!;
    expect(v.champs).toEqual({ murs: [], poussent: [], phrase: '' });
    expect(ouvrir(avec()).rangee('champs')).toBeUndefined();
  });
  it('un seul champ, puis quatre identiques : une seule ligne, qui s’ouvre sur le détail', () => {
    const un = lireRoyaume(avec({}))!.champs;
    expect(un.phrase).toMatch(/^1 champ pousse : mûr dans \d+ jours?$/);
    const e = avec({ croissance: 0.2 }, {}, { croissance: 0.7 }, {});
    const v = lireRoyaume(e)!;
    const jours = Math.ceil(Math.min(...champs(e).map((c) => c.mur!)) - 1e-6);
    expect(v.champs.phrase).toBe(`4 champs poussent : le premier sera mûr dans ${jours} jour${jours > 1 ? 's' : ''}`);
    // Le plus avancé en tête.
    expect(v.champs.poussent.map((x) => x.id)[0]).toBe('essai-2');
    expect(v.ouvrages.some((x) => x.id.startsWith('essai-'))).toBe(false);
    const p = ouvrir(e);
    expect([p.rangee('champs')!.textContent, p.rangee('champs')!.getAttribute('aria-expanded'), p.voir()]).toEqual([v.champs.phrase, 'false', []]);
    p.rangee('champs')!.click();
    expect(p.voir()).toHaveLength(4);
    expect(p.texte()).toMatch(/Champ de raves \dMûr dans/);
  });
  it('« Travaux en cours » ne compte plus ce qui pousse', () => {
    const n = lireRoyaume(avec())!.ouvrages.length;
    expect(lireRoyaume(avec({}, {}, {}))!.ouvrages).toHaveLength(n);
    // À bêcher, à semer : c'est du travail.
    expect(lireRoyaume(avec({}, { phase: 'friche', croissance: 0 }, { phase: 'bechee', croissance: 0 }))!.ouvrages).toHaveLength(n + 2);
  });
  it('un mûr parmi trois : une ligne en haut, dans « À faire », et deux qui poussent', () => {
    const e = avec({}, { phase: 'mure', culture: 'herbes', croissance: 1, depuis: village.simulation!.pas - 60 }, {});
    const v = lireRoyaume(e)!;
    expect([v.champs.murs.map((x) => x.id), v.champs.phrase.slice(0, 18)]).toEqual([['essai-1'], '2 champs poussent ']);
    const p = ouvrir(e);
    expect(p.voir()).toEqual(['ouvrage/essai-1']);
    expect(p.rangee('a-faire')).toBeDefined();
    expect(p.texte()).toMatch(/Mûr\s: à moissonner/);
  });
  it('une récolte mûre qu’une alerte annonce déjà ne se dit qu’une fois', () => {
    // Les oiseaux mangent les raves mûres : cette alerte-là en parle.
    const e = avec({ phase: 'mure', croissance: 1, depuis: village.simulation!.pas - 60 });
    const v = lireRoyaume(e)!;
    expect(v.manques.map((m) => m.id)).toContain('oiseaux:essai-0');
    expect([v.champs.murs[0]!.alerte, ouvrir(e).voir()]).toEqual([true, []]);
  });
  it('étouffé par l’herbe, ou le gel qui vient : ce champ-là se montre seul, et dit pourquoi', () => {
    const v = lireRoyaume(avec({}, { herbes: 0.8 }))!;
    expect(v.ouvrages.find((x) => x.id === 'essai-1')!.detail).toMatch(/^L’herbe l’étouffe : à désherber\. Mûr dans/);
    expect(v.champs.poussent.map((x) => x.id)).toEqual(['essai-0']);
    // La mauvaise herbe ordinaire n'est pas une nouvelle.
    expect(lireRoyaume(avec({ herbes: 0.3 }))!.champs.poussent).toHaveLength(1);
    // Fin d'automne : trop peu avancé, il ne mûrira pas.
    const e = avec({ croissance: 0.9 }, { croissance: 0.05 });
    const gele: EtatJeu = { ...e, horloge: { ...e.horloge, jour: 12 * 2 + 10 } };
    const perdus = champs(gele).filter((c) => c.perdu).map((c) => c.id);
    expect(perdus).toContain('essai-1');
    const w = lireRoyaume(gele)!;
    expect(w.ouvrages.filter((x) => x.id.startsWith('essai-')).map((x) => x.id)).toEqual(perdus);
    expect(w.ouvrages.find((x) => x.id === 'essai-1')!.detail).toMatch(/Le gel viendra avant/);
  });
});
