import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Peintre } from '../../src/catalogue/peintre';
import { climatPour, generateur } from '../../src/carte';
import { IDS_MONTURES } from '../../src/donnees/recettes';
import type { IdRessource } from '../../src/donnees/ressources';
import { unAtelier } from '../../src/jeu/banc/ateliers';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as A from '../../src/jeu/interface/atelier';
import { lireRoyaume, parRubrique } from '../../src/jeu/interface/royaume/donnees';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { avecSim, donner } from '../simulation/ferme';
import { FauxElement, faussePage } from './faux-dom';
import { telephone } from './outils';

/** La fenêtre de l'établi d'orfèvre avec les montures, telle que le créateur l'a choisie (`maquettes-composants/niveaux`). */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
let etabli: ReturnType<typeof unAtelier>;
beforeAll(() => {
  M.brancherCarte(generateur, climatPour);
  for (const [k, x] of Object.entries(faussePage())) vi.stubGlobal(k, x);
  etabli = unAtelier('etabli_orfevre', { garni: false });
});
afterAll(() => vi.unstubAllGlobals());
const avec = (quoi: Partial<Record<IdRessource, number>>, niveau = 30): EtatJeu =>
  Object.entries(quoi).reduce((e, [r, q], i) => donner(e, r as IdRessource, q, { x: etabli.p.x + 3.4 + (i % 3), y: etabli.p.y + 3 + i }), avecSim(etabli.e, { richesse: { ...etabli.e.simulation!.richesse!, niveau } }));
async function fenetre(e: EtatJeu) {
  const { tiroirAtelier } = await import('../../src/jeu/interface/tiroirs/atelier');
  const t = telephone(e);
  t.s.changerOutil('agir');
  t.s.recolte.ouvrir({ meubleId: etabli.id }, etabli.p);
  const c = tiroirAtelier(t.s, { poser() {}, oublier() {} } as unknown as Peintre, { ranger: () => {}, babillard: () => {} });
  c.rafraichir();
  const corps = c.corps as unknown as FauxElement;
  const bouton = (cle: string) => corps.tous().find((b) => b.balise === 'button' && b.dataset['cle'] === cle);
  return { corps, bouton, etat: () => t.s.partie.etat, texte: () => corps.textContent.replace(/\u00a0/g, ' ') };
}
const sections = (e: EtatJeu): (readonly [string, string[]])[] => A.lireAtelier(e, etabli.id)!.sections.map((s) => [s.titre, s.choses.map((c) => c.nom)] as const);

describe('les sections', () => {
  it('« Montures » puis « Pierres à tailler », après les bijoux ; chaque pièce avec le premier bijou qui s’en sert', () => {
    expect(sections(avec({}, 18)).map(([t]) => t)).toEqual(['Tête', 'Cou', 'Poignet', 'Doigt'].filter((t) => sections(avec({}, 18)).some(([x]) => x === t)));
    const pieces = (n: number): Record<string, string[]> => Object.fromEntries(sections(avec({}, n)).filter(([t]) => t === 'Montures' || t === 'Pierres à tailler'));
    expect(pieces(18)).toEqual({});
    expect(pieces(19)).toEqual({ Montures: ['Cercle d’argent'], 'Pierres à tailler': ['Lapis-lazuli', 'Émeraude'] });
    expect(pieces(24)).toEqual({ Montures: ['Cercle d’argent', 'Monture d’anneau', 'Chaîne d’or', 'Cercle d’or'], 'Pierres à tailler': ['Lapis-lazuli', 'Émeraude', 'Diamant'] });
    expect(sections(avec({}, 27)).map(([t]) => t)).toEqual(['Tête', 'Cou', 'Poignet', 'Doigt', 'Montures', 'Pierres à tailler']);
    // Chaque bijou une seule fois : l'ancienne façon ne se montre pas.
    const noms = sections(avec({}, 30)).flatMap(([, l]) => l);
    expect(noms).toHaveLength(21);
    expect(new Set(noms).size).toBe(21);
  });
});

describe('ce qui manque', () => {
  it('les deux manquent : « Le tout », et la question ne compte pas l’or deux fois', async () => {
    const f = await fenetre(avec({ or: 2, lapis_brut: 12 }));
    expect(f.texte()).toContain('Il faut 2 chaînes d’or et 2 pierres de lapis-lazuli : les faire d’abord');
    const b = f.bouton('deux/bijou_collier_lapis_monte')!;
    expect(b.textContent).toBe('Le tout');
    b.click();
    // Deux pépites (240) et douze lapis bruts (180).
    expect(f.texte()).toMatch(/Commander le tout \?.*Pour 420 pièces de matières/s);
    f.bouton('oui/deux/bijou_collier_lapis_monte')!.click();
    expect(S.lireFours(f.etat())!.fours.find((x) => x.objetId === etabli.id)!.file.map((o) => o.recette)).toEqual(['taille_lapis', 'bijou_collier_lapis_monte']);
    expect(f.texte()).toMatch(/Chaîne d’or, 2 fois.*pour : collier de lapis-lazuli/s);
  });
  it('une seule manque : « Les deux » ; accordé comme il faut', async () => {
    const e = avec({ or: 1, lapis_lazuli: 1 });
    expect(A.dabordVu(e, etabli.id, 'bijou_lapis_monte', 1)).toMatchObject({ phrase: 'Il faut 1 monture d’anneau : la faire d’abord', tous: 'les deux' });
    expect((await fenetre(e)).bouton('deux/bijou_lapis_monte')!.textContent).toBe('Les deux');
    expect(A.dabordVu(avec({ monture_cercle_or: 2, emeraude_brute: 12 }), etabli.id, 'bijou_bracelet_emeraude_monte', 1)!.phrase).toBe('Il faut 1 émeraude : la faire d’abord');
    expect(A.dabordVu(avec({ or: 1, diamant: 1 }), etabli.id, 'bijou_diamant_monte', 1)!.phrase).toBe('Il faut 1 cercle d’or : le faire d’abord');
  });
  it('le compteur s’arrête à neuf pièces à la fois, et le dit', async () => {
    const f = await fenetre(avec({ or: 40, emeraude: 40 }));
    f.bouton('chose/bijou_couronne_montee')!.click();
    for (let k = 0; k < 2; k++) f.bouton('combien/+')!.click();
    expect(f.bouton('combien/+')!.disabled).toBe(true);
    expect(f.texte()).toContain('3 au plus d’un coup : l’établi fait neuf cercles d’or à la fois.');
    expect(f.bouton('deux-n/bijou_couronne_montee')!.textContent).toBe('Commander les deux');
    const v = (e: EtatJeu, r: string) => { const x = A.lireAtelier(e, etabli.id)!; return A.dUnCoup(x, x.sections.flatMap((s) => s.choses).find((c) => c.recette === r)!); };
    expect(v(avec({ or: 40, lapis_lazuli: 40 }), 'bijou_collier_lapis_monte')).toEqual({ max: 4, limite: 'monture_chaine' });
    expect(v(avec({ or: 40, lapis_lazuli: 40, monture_chaine: 2 }), 'bijou_collier_lapis_monte')).toEqual({ max: 5, limite: 'monture_chaine' });
    // Les pierres aussi se taillent par neuf ; mais sans or ni brutes, rien n'arrête : la commande attend.
    expect(v(avec({ monture_chaine: 20, lapis_brut: 200 }), 'bijou_collier_lapis_monte')).toEqual({ max: 4, limite: 'lapis_lazuli' });
    expect(v(avec({ monture_chaine: 2, lapis_lazuli: 2 }), 'bijou_collier_lapis_monte')).toEqual({ max: 9 });
    // Assez de montures d'avance, ou un bijou sans monture : neuf, comme partout.
    expect(v(avec({ monture_chaine: 20, lapis_lazuli: 40 }), 'bijou_collier_lapis_monte')).toEqual({ max: 9 });
    expect(v(avec({ or: 40 }), 'bijou_anneau_or')).toEqual({ max: 9 });
  });
});

it('Réserves : une famille « Montures », après les matériaux', () => {
  const v = lireRoyaume(avec({ planches: 3, monture_chaine: 2, monture_cercle_or: 1 }))!;
  const g = parRubrique(v.reserves, false, true);
  const i = g.findIndex((x) => x.titre === 'Montures');
  expect(g[i]!.lignes.map((l) => [l.id, l.quantite])).toEqual(expect.arrayContaining([['monture_chaine', 2], ['monture_cercle_or', 1]]));
  expect(g[i - 1]!.lignes.map((l) => l.id)).toContain('planches');
  expect(g.filter((x) => x.titre !== 'Montures').flatMap((x) => x.lignes).some((l) => (IDS_MONTURES as readonly string[]).includes(l.id))).toBe(false);
  // Sans monture, pas de famille vide.
  expect(parRubrique(lireRoyaume(avec({ planches: 3 }))!.reserves, false, true).some((x) => x.titre === 'Montures')).toBe(false);
});
