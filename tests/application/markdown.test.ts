import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { numeroVersion } from '../../scripts/application';
import { convertir, enLigne } from '../../scripts/markdown';
import { PAGES_TEXTE, fabriquerPage } from '../../scripts/pages-texte';

const html = (s: string): string => convertir(s).html.replace(/\n/g, '');

describe('Markdown vers HTML', () => {
  it('met en forme une ligne', () => {
    expect(enLigne('**gras *et* plus** et *italique*, `a*b*c`')).toBe('<strong>gras <em>et</em> plus</strong> et <em>italique</em>, <code>a*b*c</code>');
    expect(enLigne('**⋮** puis **b**, *x* et *a **b** c*')).toBe('<strong>⋮</strong> puis <strong>b</strong>, <em>x</em> et <em>a <strong>b</strong> c</em>');
    expect(enLigne('40 * 40 * 2, nom_de_fichier, \\*rien\\*')).toBe('40 * 40 * 2, nom_de_fichier, *rien*');
    expect(enLigne('**https://exemple.fr/a/**')).toBe('<strong><a href="https://exemple.fr/a/" rel="noopener">https://exemple.fr/a/</a></strong>');
    expect(enLigne('[le **PDF**](a.pdf)')).toBe('<a href="a.pdf" download>le <strong>PDF</strong></a>');
  });
  it('échappe le HTML et refuse les adresses qui s’exécutent', () => {
    expect(html('<img src=x onerror=alert(1)> & "q"')).toBe('<p>&lt;img src=x onerror=alert(1)&gt; &amp; &quot;q&quot;</p>');
    expect(enLigne('`<b>`')).toBe('<code>&lt;b&gt;</code>');
    expect(enLigne('[a](javascript:void)')).toBe('a');
    expect(enLigne('[a](x"y)')).toBe('<a href="x&quot;y">a</a>');
  });
  it('imbrique les listes et garde les numéros après une ligne vide', () => {
    expect(html('- a\n  - b\n  - c\n    1. d\n- e')).toBe('<ul><li>a<ul><li>b</li><li>c<ol><li>d</li></ol></li></ul></li><li>e</li></ul>');
    expect(html('1. a\n2. b\n\n3. c\n\nfin')).toBe('<ol><li>a</li><li>b</li><li>c</li></ol><p>fin</p>');
    expect(html('3. a\n- b')).toBe('<ol start="3"><li>a</li></ol><ul><li>b</li></ul>');
    expect(html('- a\n  suite\n\n  autre')).toBe('<ul><li><p>a suite</p><p>autre</p></li></ul>');
  });
  it('fait tableaux, citations, lignes, code et titres uniques', () => {
    expect(html('| a | b |\n|---|--:|\n| **1** | x \\| y |')).toContain('<tbody><tr><td><strong>1</strong></td><td style="text-align: right">x | y</td></tr></tbody>');
    expect(html('> a\n> b\n\n---\n\n```\n<x> **\n```')).toBe('<blockquote><p>a b</p></blockquote><hr /><pre tabindex="0"><code>&lt;x&gt; **</code></pre>');
    expect(convertir('## Été\n## Été').titres.map((t) => t.id)).toEqual(['ete', 'ete-2']);
  });
});

describe.each(Object.entries(PAGES_TEXTE))('%s', (nom, { source }) => {
  const brut = readFileSync(source, 'utf8');
  const { html: rendu, titres } = convertir(brut);

  it('ne laisse voir aucun signe Markdown', () => {
    const visible = rendu.replace(/<h\d.*?>\d+\. /g, '').replace(/<code>.*?<\/code>/gs, '').replace(/<[^>]+>/g, '\n');
    expect(visible.split('\n').filter((l) => /\*|`|\]\(|\||^\s*(#{1,6}|[-+>]|&gt;|\d+[.)])\s|-{3}/.test(l))).toEqual([]);
  });
  it('garde tous les titres, éléments de liste et rangs de tableau', () => {
    const lignes = brut.split('\n');
    expect(titres).toHaveLength(lignes.filter((l) => /^#+ /.test(l)).length);
    expect(rendu.match(/<li>/g) ?? []).toHaveLength(lignes.filter((l) => /^\s*([-*]|\d+\.) /.test(l)).length);
    expect(rendu.match(/<tr>/g) ?? []).toHaveLength(lignes.filter((l) => /^\|(?!---)/.test(l)).length);
  });
  it('ferme ce qu’elle ouvre, et la page contient tout', () => {
    const pile: string[] = [];
    for (const [, fin, balise] of rendu.replace(/<hr \/>/g, '').matchAll(/<(\/?)([a-z0-9]+)[^>]*>/g)) {
      if (fin) expect(pile.pop()).toBe(balise);
      else pile.push(balise!);
    }
    expect(pile).toEqual([]);
    // La page remplace le repère {{version}} par le numéro de version du jeu.
    expect(fabriquerPage(nom)).toContain(rendu.replaceAll('{{version}}', numeroVersion()));
    expect(fabriquerPage(nom)).not.toContain('{{version}}');
  });
});
