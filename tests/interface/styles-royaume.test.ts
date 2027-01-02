import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** Une feuille de style propre à une rubrique ne nomme rien qu'une autre page porte aussi : sans cela, l'une habille l'autre sans le savoir. */
const ICI = 'src/jeu/interface/royaume/';
const lire = (f: string): string => readFileSync(ICI + f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const classes = (css: string): Set<string> => new Set([...css.matchAll(/([^{}]+)\{/g)].flatMap((m) => [...m[1]!.matchAll(/\.([a-z][\w-]*)/g)].map((x) => x[1]!)));
/** Les mots écrits entre apostrophes ou accents graves : c'est là que sont les classes. */
const portees = (ts: string): Set<string> => new Set([...ts.matchAll(/'([^'\n]*)'|`([^`]*)`/g)].flatMap((m) => (m[1] ?? m[2] ?? '').replace(/\$\{[^}]*\}/g, ' ').split(/\s+/)));
const communes = new Set([...classes(lire('royaume.css')), ...classes(lire('standard.css'))]);
const PAGES = readdirSync(ICI).filter((f) => f.endsWith('.ts') && !['standard.ts', 'page.ts', 'outils.ts', 'index.ts'].includes(f));

describe('les feuilles des rubriques', () => {
  it.each([
    ['gens.css', ['gens.ts', 'familles.ts', 'lieux.ts', 'ma-famille.ts', 'metiers.ts', 'qui.ts']],
    ['equipement.css', ['page-equipement.ts', 'habiller.ts']],
    ['argent.css', ['commerce.ts', 'au-village.ts', 'impots.ts', 'prets.ts']],
  ] as const)('%s : ses noms ne servent qu’à ses pages', (feuille, siennes) => {
    const noms = [...classes(lire(feuille))].filter((c) => c.includes('-') && !communes.has(c));
    expect(noms.length).toBeGreaterThan(10);
    const fautes = PAGES.filter((f) => !(siennes as readonly string[]).includes(f)).flatMap((f) => { const la = portees(readFileSync(ICI + f, 'utf8')); return noms.filter((c) => la.has(c)).map((c) => `.${c} dans ${f}`); });
    expect(fautes).toEqual([]);
  });
});
