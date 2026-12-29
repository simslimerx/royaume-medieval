import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import type { Plugin } from 'vite';
import { numeroVersion } from './application';
import { convertir, echapper } from './markdown';

/**
 * Pages de lecture de l'application, fabriquées à partir des textes du projet : le Markdown est la seule source.
 * Le fichier .html à la racine ne sert que d'adresse à Vite ; tout son contenu vient d'ici.
 */
export const PAGES_TEXTE: Readonly<Record<string, { source: string; titre: string; joints?: readonly string[] }>> = {
  // Les fichiers joints sont copiés à côté de la page, comme ils le sont à côté du texte.
  'chapitres.html': { source: 'docs/CHAPITRES.md', titre: 'Où en est le jeu', joints: ['docs/Royaume-medieval-chapitres.pdf'] },
};

const lire = (chemin: string): Buffer => readFileSync(new URL(`../${chemin}`, import.meta.url));

export function fabriquerPage(nom: string): string {
  const { source, titre } = PAGES_TEXTE[nom]!;
  // Le repère {{version}} d'un texte reçoit le numéro affiché dans le jeu, au moment de la construction.
  const { html, titres } = convertir(lire(source).toString('utf8').replaceAll('{{version}}', numeroVersion()));
  const sommaire = titres.filter((t) => t.niveau === 2).map((t) => `<li><a href="#${t.id}">${t.html}</a></li>`).join('\n');
  return `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <meta name="color-scheme" content="light dark" />
    <meta name="theme-color" content="#2b2118" data-jour="#2b2118" data-nuit="#0e0d16" />
    <script>
      // Avant le premier affichage : le dernier choix jour ou nuit, sinon le thème du téléphone.
      (function () {
        var moment;
        try {
          moment = localStorage.getItem('royaume-moment');
        } catch (e) {}
        if (moment !== 'nuit' && moment !== 'jour') moment = matchMedia('(prefers-color-scheme: dark)').matches ? 'nuit' : 'jour';
        document.documentElement.setAttribute('data-moment', moment);
        var meta = document.querySelector('meta[name="theme-color"]');
        meta.setAttribute('content', meta.getAttribute('data-' + moment));
      })();
    </script>
    <link rel="icon" href="data:," />
    <title>${echapper(titre)} — Royaume médiéval</title>
    <link rel="stylesheet" href="/src/application/lecture.css" />
  </head>
  <body>
    <nav class="barre" aria-label="Navigation">
      <a href="./index.html"><span aria-hidden="true">‹</span> Retour à l’accueil</a>
      <a href="#sommaire" id="vers-sommaire">Sommaire</a>
    </nav>
    <main>
      <details id="sommaire">
        <summary>Sommaire</summary>
        <ul>
${sommaire}
        </ul>
      </details>
      <article>
${html}
      </article>
    </main>
    <script>
      document.getElementById('vers-sommaire').addEventListener('click', function () {
        document.getElementById('sommaire').open = true;
      });
    </script>
  </body>
</html>
`;
}

export function pagesTexte(): Plugin {
  return {
    name: 'royaume-pages-texte',
    transformIndexHtml: {
      order: 'pre',
      handler: (html, { filename }) => (basename(filename) in PAGES_TEXTE ? fabriquerPage(basename(filename)) : html),
    },
    generateBundle() {
      for (const joint of Object.values(PAGES_TEXTE).flatMap((p) => p.joints ?? [])) this.emitFile({ type: 'asset', fileName: basename(joint), source: lire(joint) });
    },
  };
}
