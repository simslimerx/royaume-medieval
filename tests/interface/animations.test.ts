import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';

/**
 * Quand l'appareil peine, l'écran garde l'image du début d'une animation alors que les boutons sont déjà à leur place : le doigt touche à côté de ce
 * qu'il voit. Ce qui paraît ne vient donc jamais de loin. Une boussole peut tourner : on ne la touche pas pendant ce temps.
 */
const LOIN = 10;
const SANS_BOUTON = new Set(['tourner-boussole']);
const dossier = new URL('../../src/jeu/', import.meta.url);
const styles = (readdirSync(dossier, { recursive: true }) as string[]).filter((f) => f.endsWith('.css'));
const parues = styles.flatMap((f) => [...readFileSync(new URL(f, dossier), 'utf8').matchAll(/@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*)\s*\}/g)].map((m) => [m[1]!, m[2]!] as const));

it('on lit bien les animations du jeu', () => expect(parues.map(([nom]) => nom)).toEqual(expect.arrayContaining(['monter', 'glisser', 'paraitre', 'deplier'])));
it.each(parues.filter(([nom]) => !SANS_BOUTON.has(nom)))('« %s » ne déplace rien de plus de dix pixels', (_nom, etapes) => {
  for (const [, valeur] of etapes.matchAll(/(?:transform|translate|scale|rotate)\s*:\s*([^;}]+)/g)) {
    expect(valeur).toMatch(/^(none|translate[XY]?\((-?\d+(\.\d+)?px(,\s*)?)+\))\s*$/);
    for (const [, n] of valeur!.matchAll(/(-?\d+(?:\.\d+)?)px/g)) expect(Math.abs(Number(n))).toBeLessThanOrEqual(LOIN);
  }
});

/** Les mouvements lancés par le code passent par `arriver`, qui les borne. Les autres, un par un, et pourquoi. */
const PAR_LE_CODE: Readonly<Record<string, string>> = {
  'interface/glissement.ts': '`arriver` lui-même',
  'interface/royaume/page.ts': 'une page de Royaume suit le doigt ; juste après, `glisserDeCote` ignore les touchers',
  'interface/vie.ts': 'un message que l’on écarte suit le doigt ; juste après, `glisserDeCote` ignore les touchers',
};
it('aucun autre mouvement n’est lancé par le code', () => {
  const code = (readdirSync(dossier, { recursive: true }) as string[]).filter((f) => f.endsWith('.ts') && /\.animate\(/.test(readFileSync(new URL(f, dossier), 'utf8')));
  expect(code.sort()).toEqual(Object.keys(PAR_LE_CODE).sort());
});
