import { describe, expect, it } from 'vitest';
import { MEUBLES } from '../../src/donnees/meubles';
import { finitionNeuve } from '../../src/economie';
import { compter, finitionSuivante, lireMeublePose, lireSorte, ouverture, premiereVue } from '../../src/jeu/interface/meubler/donnees';
import { CACHES } from '../../src/jeu/interface/ajouts';
import { avecMeuble, avecReserves, creerExemple } from '../../src/jeu/interface/meubler/exemple';
import { placer } from '../../src/jeu/interface/meubler/place';
import { RUBRIQUES, prixNeuf, rubriqueDe, sorte, sorteDuMeuble, sortesDe, versionsDe } from '../../src/jeu/interface/meubler/rubriques';
import { ameliorer, faisable, finitionDe } from '../../src/simulation';

const caravane = creerExemple('caravane');
const installe = creerExemple('installe');
const menuisier = creerExemple('menuisier');
const atelier = creerExemple('atelier');

describe('les six rubriques', () => {
  it('rangent chaque meuble une fois et une seule', () => {
    const ranges = RUBRIQUES.flatMap((r) => r.sortes.flatMap((s) => s.types));
    // Chapitre 6 : la refonte de Construire leur donnera leur place. D'ici là, ils se montrent d'eux-mêmes dans Décorer, sous « Autres ». Une fois rangés, vider cette liste.
    const aPlacer = ['bibliotheque', 'etabli_orfevre', 'pupitre_copiste'];
    expect([...ranges, ...aPlacer].sort()).toEqual(Object.keys(MEUBLES).sort());
    expect(RUBRIQUES).toHaveLength(6);
    expect(RUBRIQUES.flatMap((r) => sortesDe(r)).filter((s) => s.id === 'autres').flatMap((s) => [...s.types].sort())).toEqual(aPlacer);
  });
  it('mettent toutes les lumières sous « Éclairer », dans Décorer, et la baignoire dans Dormir', () => {
    for (const m of Object.values(MEUBLES).filter((x) => x.categorie === 'lumiere')) expect(sorteDuMeuble(m.id)?.id).toBe('eclairer');
    expect(rubriqueDe('eclairer')?.id).toBe('decorer');
    expect(rubriqueDe('baignoire')?.id).toBe('dormir');
  });
  it('montrent les versions du plus simple au plus riche', () => {
    for (const s of RUBRIQUES.flatMap((r) => r.sortes)) {
      const n = versionsDe(s).map((e) => e.niveau!);
      expect(n).toHaveLength(s.types.filter((t) => !CACHES.has(t)).length);
      expect(n).toEqual([...n].sort((a, b) => a - b));
    }
    expect(compter(sorte('lit')!, 9)).toBe('9 versions');
    expect(compter(sorte('animaux')!, 3)).toBe('3 choix');
  });
});

describe('les meubles cachés', () => {
  it('ne paraissent ni dans une carte, ni parmi les plus riches', () => {
    const provisions = sorte('provisions')!;
    const sans = versionsDe(provisions, new Set(['saloir', 'cellier'])).map((e) => e.id);
    expect(sans).not.toContain('saloir');
    expect(sans).not.toContain('cellier');
    expect(sans).toContain('jarre');
    for (const r of RUBRIQUES) for (const s of sortesDe(r)) for (const e of versionsDe(s)) expect(CACHES.has(e.id), e.id).toBe(false);
  });
  it('retirent la carte d’une sorte entièrement cachée, mais un meuble déjà posé garde son menu', () => {
    const manger = RUBRIQUES.find((r) => r.id === 'manger')!;
    expect(sortesDe(manger, new Set(sorte('banc')!.types)).map((s) => s.id)).toEqual(['table', 'chaise']);
    for (const t of CACHES) if (t in MEUBLES) expect(lireMeublePose(avecMeuble(installe, t), 'essai')).not.toBeNull();
  });
});

describe('une sorte de meuble', () => {
  it('propose le plus riche que l’on puisse faire, selon la simulation', () => {
    const v = lireSorte(installe, sorte('lit')!);
    expect(v.meilleur).toMatchObject({ type: 'lit_planches', dispo: { texte: 'Possible', ton: 'bon' }, caravane: false });
    for (const x of v.versions) expect(!x.dispo.raison, x.type).toBe(faisable(installe, { genre: 'meuble', type: x.type }).possible);
  });
  it('sans rien en réserve, propose un modèle que l’on saurait faire', () => {
    const v = lireSorte(avecReserves(installe, {}), sorte('table')!);
    expect(v.meilleur.dispo.ton).toBe('manque');
    expect(v.meilleur.dispo.raison).toBeUndefined();
  });
  it('donne le lit de la caravane tel quel', () => {
    const v = lireSorte(caravane, sorte('lit')!);
    expect(v.meilleur).toMatchObject({ type: 'lit_planches', caravane: true, dispo: { mot: 'Caravane\u00a0:\u00a01', texte: 'Dans ta caravane\u00a0:\u00a01', ton: 'bon' } });
  });
  it('dit chaque état en un mot court', () => {
    for (const base of [caravane, installe, avecReserves(installe, {})]) {
      for (const s of RUBRIQUES.flatMap((r) => r.sortes)) for (const v of lireSorte(base, s).versions) expect(v.dispo.mot, v.dispo.texte).toMatch(/^(?!Il |Tu )[A-ZÀÉ0-9].{0,24}$/);
    }
  });
  it('en Atelier, tout est possible', () => {
    const v = lireSorte(atelier, sorte('lit')!);
    expect(v.versions.every((x) => x.dispo.texte === 'Possible')).toBe(true);
    expect(v.meilleur.type).toBe('baldaquin_dore');
  });
});

describe('un meuble posé', () => {
  it('propose l’amélioration suivante, que la simulation accepte', () => {
    const e = avecMeuble(menuisier, 'table_ciree');
    const a = lireMeublePose(e, 'essai')!.amelioration;
    if (!a || typeof a === 'string') throw new Error('pas d’amélioration');
    expect(a).toMatchObject({ permis: true });
    expect(a.prix.length).toBeGreaterThan(0);
    expect(a.atout).toMatch(/^Vaut \d+ pièces de plus, par ton menuisier$/);
    const r = ameliorer(e, 'essai', a.vers);
    expect(r.ok).toBe(true);
    if (r.ok) expect(lireMeublePose(r.etat, 'essai')!.amelioration).toBe('En cours');
    // Lire n'a rien commandé.
    expect(e.simulation!.chantiers).toEqual(menuisier.simulation!.chantiers);
  });
  it('dit qu’il faut un menuisier quand il n’y en a pas', () => {
    expect(lireMeublePose(avecMeuble(installe, 'table_ciree'), 'essai')!.amelioration).toMatchObject({ permis: false, dispo: { mot: 'Menuisier', texte: 'Il faut un menuisier', ton: 'manque' } });
  });
  it('laisse faire soi-même le plus simple', () => {
    expect(lireMeublePose(avecMeuble(installe, 'treteaux'), 'essai')!.amelioration).toBeTruthy();
    expect(lireMeublePose(avecMeuble(installe, 'buche'), 'essai')).not.toBeNull();
  });
  it('ne propose rien d’absurde', () => {
    expect(lireMeublePose(avecMeuble(installe, 'chat'), 'essai')).toMatchObject({ amelioration: null, plusRiches: [] });
    expect(lireMeublePose(avecMeuble(installe, 'lit_planches', 'essai', false), 'essai')!.amelioration).toBe('Pas encore fini');
    expect(lireMeublePose(avecMeuble(menuisier, 'baldaquin_dore'), 'essai')).toMatchObject({ amelioration: 'Au plus beau', plusRiches: [] });
    expect(lireMeublePose(avecMeuble(atelier, 'lit_planches'), 'essai')!.amelioration).toBeNull();
    expect(lireMeublePose(installe, 'inconnu')).toBeNull();
  });
  it('remplace par les versions au-dessus de la sienne, et d’elles seules', () => {
    const v = lireMeublePose(avecMeuble(installe, 'lit_planches'), 'essai')!;
    expect(v.plusRiches.map((x) => x.type)).toEqual(['lit_bois', 'lit_sculpte', 'lit_colonnes', 'lit_rideaux', 'lit_courtines', 'baldaquin', 'baldaquin_dore']);
  });
  it('se lit pour tous les meubles, avec ou sans menuisier', () => {
    for (const type of Object.keys(MEUBLES)) {
      for (const base of [installe, menuisier, atelier]) {
        const e = avecMeuble(base, type);
        const v = lireMeublePose(e, 'essai')!;
        if (v.amelioration && typeof v.amelioration !== 'string' && v.amelioration.permis) expect(ameliorer(e, 'essai', v.amelioration.vers).ok, type).toBe(true);
      }
      const suite = finitionSuivante(type, finitionNeuve(type));
      if (suite) expect(suite).not.toBe(finitionDe(installe, { id: 'x', type }));
    }
  });
});

describe('l’ouverture d’une liste', () => {
  const lits = lireSorte(installe, sorte('lit')!).versions;
  const ouvre = (v: typeof lits, n: number): string => v[ouverture(v, n)]!.type;
  it('va du moins cher en haut au plus cher en bas, selon les vrais prix', () => {
    for (const s of RUBRIQUES.flatMap((r) => r.sortes)) {
      const p = versionsDe(s).map((e) => prixNeuf(e.id));
      expect(p, s.id).toEqual([...p].sort((a, b) => a - b));
    }
  });
  it('se fait au niveau de richesse, la ligne au milieu de la fenêtre', () => {
    expect([1, 5, 9].map((n) => ouvre(lits, n))).toEqual(['paillasse', 'lit_colonnes', 'baldaquin_dore']);
    expect([1, 5, 9].map((n) => premiereVue(ouverture(lits, n), lits.length, 5))).toEqual([0, 3, 5]);
    expect(premiereVue(1, 3, 5)).toBe(0);
  });
  it('prend la première possible du niveau, ou la plus proche en dessous', () => {
    const avec = (manquent: string[]): typeof lits => lireSorte(installe, sorte('coffre')!).versions.map((v) => ({ ...v, dispo: { ...v.dispo, ton: manquent.includes(v.type) ? 'manque' : 'bon' } }));
    expect(ouvre(avec([]), 2)).toBe('caisse');
    expect(ouvre(avec(['caisse']), 2)).toBe('tonneau');
    expect(ouvre(avec(['caisse', 'tonneau', 'coffre']), 2)).toBe('caisse');
    // Foyers : niveaux 1, 2, puis 6.
    expect(ouvre(lireSorte(installe, sorte('foyer')!).versions, 5)).toBe('atre_pierre');
    // Bancs : le premier est au niveau 2.
    expect(ouvre(lireSorte(installe, sorte('banc')!).versions, 1)).toBe('banc');
  });
});

describe('la place du petit menu', () => {
  const ecran = { x0: 0, y0: 0, x1: 390, y1: 844 };
  it('au-dessus de la carte touchée, sans sortir de l’écran', () => {
    expect(placer({ x0: 12, y0: 620, x1: 110, y1: 760 }, ecran, 300, 400)).toEqual({ x: 8, y: 212, hauteur: 400 });
  });
  it('à côté quand il n’y a de place ni dessus ni dessous', () => {
    expect(placer({ x0: 580, y0: 160, x1: 844, y1: 300 }, { x0: 0, y0: 0, x1: 844, y1: 390 }, 300, 400)).toEqual({ x: 272, y: 8, hauteur: 374 });
  });
  it('reste toujours dans l’écran', () => {
    for (let x = 0; x <= 390; x += 30) for (let y = 0; y <= 844; y += 30) for (const h of [120, 344, 700, 1200]) {
      const p = placer({ x0: x - 20, y0: y - 20, x1: x + 20, y1: y + 20 }, ecran, 300, h);
      expect(p.x >= 0 && p.x + 300 <= 390 && p.y >= 0 && p.y + p.hauteur <= 844, `${x} ${y} ${h}`).toBe(true);
      expect(p.hauteur).toBeGreaterThan(100);
    }
  });
});
