import { execSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { type Plugin } from 'vite';

/**
 * Fait du site une application installable. Sert seulement à la construction du site (vite.config.ts) :
 * ni `npm run dev`, ni les pages en un seul fichier (fichier-unique.mjs) ne reçoivent quoi que ce soit.
 */

/** Chapitre en cours du jeu : premier chiffre du numéro de version. À changer à chaque nouveau chapitre. */
const CHAPITRE = 6;
/**
 * Numéro du dernier envoi en ligne du chapitre précédent : la suite repart de zéro à chaque chapitre (« v6.000 », « v6.001 »…).
 * À un nouveau chapitre : changer CHAPITRE, et mettre ici le numéro du dernier envoi fait (celui de la dernière version en ligne), plus un.
 * Le chapitre 5 avait gardé la suite d'avant (0) ; le chapitre 6 repart à zéro après l'envoi 75.
 */
const PREMIER_ENVOI = 76;

/** Numéro lisible de la version : « v2.020 » au vingtième envoi en ligne ; à défaut, le commit. */
export function numeroVersion(): string {
  const envoi = Number(process.env['GITHUB_RUN_NUMBER']);
  if (Number.isInteger(envoi) && envoi > 0) return `v${CHAPITRE}.${String(Math.max(0, envoi - PREMIER_ENVOI)).padStart(3, '0')}`;
  const connu = process.env['GITHUB_SHA'];
  if (connu) return connu.slice(0, 7);
  try {
    return execSync('git rev-parse --short=7 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return 'local';
  }
}

/** Icônes lues par le système au moment d’installer, et le PDF à envoyer (3 Mo) : inutiles hors ligne. */
const HORS_CACHE = /masque|apple|\.pdf$/;

export function application(): Plugin[] {
  const version = `${new Date().toISOString().slice(0, 19)}Z ${numeroVersion()}`;
  let dossierPublic = '';
  const tailles: Record<string, number> = {};
  return [
    {
      name: 'royaume-application-script',
      apply: 'build',
      transformIndexHtml: {
        order: 'pre',
        handler: () => [{ tag: 'script', attrs: { type: 'module', src: '/src/application/page.ts' }, injectTo: 'body' }],
      },
    },
    {
      name: 'royaume-application',
      apply: 'build',
      configResolved(config) {
        dossierPublic = config.publicDir;
      },
      transformIndexHtml: {
        order: 'post',
        handler: (html) => ({
          html: html.replace(/\s*<link rel="icon" href="data:,"\s*\/?>/, ''),
          tags: [
            { tag: 'meta', attrs: { name: 'version-royaume', content: version } },
            { tag: 'link', attrs: { rel: 'manifest', href: './application.webmanifest' } },
            { tag: 'link', attrs: { rel: 'icon', type: 'image/png', sizes: '48x48', href: './icones/favicon-48.png' } },
            { tag: 'link', attrs: { rel: 'apple-touch-icon', href: './icones/icone-apple-180.png' } },
            ...(html.includes('name="theme-color"') ? [] : [{ tag: 'meta', attrs: { name: 'theme-color', content: '#2b2118' } }]),
          ].map((t) => ({ ...t, injectTo: 'head' as const })),
        }),
      },
      generateBundle: {
        order: 'post',
        handler(_, bundle) {
          const publics = readdirSync(dossierPublic, { recursive: true, withFileTypes: true })
            .filter((f) => f.isFile())
            .map((f) => `${f.parentPath}/${f.name}`.slice(dossierPublic.length + 1).replaceAll('\\', '/'));
          const fichiers = [...Object.keys(bundle), ...publics].filter((f) => !f.endsWith('.map') && !HORS_CACHE.test(f)).sort();
          // Le service worker refuse un fichier vide ou tronqué. Les pages HTML peuvent encore changer après nous.
          for (const f of fichiers.filter((x) => !x.endsWith('.html'))) {
            const b = bundle[f];
            tailles[f] = !b ? statSync(join(dossierPublic, f)).size : Buffer.byteLength(b.type === 'chunk' ? b.code : b.source);
          }
          const source = readFileSync(new URL('../src/application/service-worker.js', import.meta.url), 'utf8')
            .replace('{ __TAILLES__: 0 }', () => JSON.stringify(tailles))
            .replace("'__VERSION__'", () => JSON.stringify(version))
            .replace("['__FICHIERS__']", () => JSON.stringify(fichiers));
          this.emitFile({ type: 'asset', fileName: 'sw.js', source });
        },
      },
      // Une taille fausse empêcherait toute mise à jour sur les téléphones : on ne construit pas un tel site.
      writeBundle({ dir }) {
        for (const [f, n] of Object.entries(tailles)) {
          const vrai = statSync(join(dir!, f)).size;
          if (vrai !== n) throw new Error(`${f} : ${vrai} octets écrits, ${n} annoncés au service worker.`);
        }
      },
    },
  ];
}
