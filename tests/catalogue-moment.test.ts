import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CLE_MOMENT } from '../src/catalogue/moment';

const html = readFileSync('catalogue.html', 'utf8');
const htmlStyle = readFileSync('style.html', 'utf8');
const theme = readFileSync('src/catalogue/theme.css', 'utf8');
/** Le vrai script de tête de page, exécuté avec un faux navigateur. */
const script = /<script>([\s\S]*?)<\/script>/.exec(html)![1]!;
const couleurs = { 'data-jour': /data-jour="([^"]+)"/.exec(html)![1]!, 'data-nuit': /data-nuit="([^"]+)"/.exec(html)![1]! };

function ouvrir(o: { sombre?: boolean; retenu?: string; adresse?: string; bloque?: boolean }): { moment?: string; barre?: string } {
  const page: { moment?: string; barre?: string } = {};
  const document = {
    documentElement: { setAttribute: (_: string, v: string) => { page.moment = v; } },
    querySelector: () => ({ getAttribute: (n: keyof typeof couleurs) => couleurs[n], setAttribute: (_: string, v: string) => { page.barre = v; } }),
  };
  const localStorage = {
    getItem(cle: string) {
      if (o.bloque) throw new Error('stockage bloqué');
      return cle === CLE_MOMENT ? (o.retenu ?? null) : null;
    },
  };
  new Function('document', 'localStorage', 'location', 'matchMedia', script)(document, localStorage, { search: o.adresse ?? '' }, () => ({ matches: !!o.sombre }));
  return page;
}

describe('moment de départ du catalogue', () => {
  it('suit le thème du téléphone', () => {
    expect(ouvrir({ sombre: true })).toEqual({ moment: 'nuit', barre: couleurs['data-nuit'] });
    expect(ouvrir({ sombre: false })).toEqual({ moment: 'jour', barre: couleurs['data-jour'] });
  });

  it("préfère le dernier choix du visiteur, s'il est valable", () => {
    expect(ouvrir({ sombre: true, retenu: 'jour' }).moment).toBe('jour');
    expect(ouvrir({ sombre: false, retenu: 'nuit' }).moment).toBe('nuit');
    expect(ouvrir({ sombre: true, retenu: 'autre' }).moment).toBe('nuit');
  });

  it("marche sans stockage, et obéit d'abord à l'adresse", () => {
    expect(ouvrir({ sombre: true, bloque: true }).moment).toBe('nuit');
    expect(ouvrir({ bloque: true }).moment).toBe('jour');
    expect(ouvrir({ retenu: 'jour', adresse: '?tout&nuit' }).moment).toBe('nuit');
    expect(ouvrir({ sombre: true, adresse: '?jour' }).moment).toBe('jour');
  });

  it('donne à la barre du téléphone la couleur de l’en-tête dans chaque thème', () => {
    const fonds = [...theme.matchAll(/^ {2}--entete: (#\w+);/gm)].map((m) => m[1]);
    expect(fonds).toEqual([couleurs['data-jour'], couleurs['data-nuit']]);
  });

  it('est le même dans la planche de style', () => {
    const tete = (page: string): string => page.slice(0, page.indexOf('<link rel="icon"'));
    expect(tete(htmlStyle)).toBe(tete(html));
  });
});
