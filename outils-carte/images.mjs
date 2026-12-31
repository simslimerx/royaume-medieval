/** Peint toutes les images de la carte avec le moteur de dessin du jeu, et les range sur une seule planche. */
import { createRequire } from 'node:module';
import { createServer } from 'vite';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node-tools/node_modules/playwright')); }

export async function peindre(racine, cles, cote = 100) {
  const serveur = await createServer({ root: racine, configFile: false, logLevel: 'error', server: { port: 7300 + (process.pid % 90), hmr: false, watch: null } });
  await serveur.listen(); const navigateur = await chromium.launch();
  try {
    const page = await navigateur.newPage(); page.on('pageerror', (e) => console.error('image :', e.message));
    await page.goto(`${serveur.resolvedUrls.local[0]}index.html`);
    return await page.evaluate(async ({ cles, cote }) => {
      const L = (p) => import(/* @vite-ignore */ p);
      const [{ catalogueComplet }, { dessinerVignette, dessinerFinition }, { dessinerRessource, dessinerImageSoif }, { iconeOutil }, { icone }, { ICONE_EQUIPEMENT }, attelage, { envPourHeure }, { creerAffut }] = await Promise.all(['/src/catalogue/complet.ts', '/src/catalogue/vignette.ts', '/src/rendu/ressources/index.ts', '/src/rendu/outils/index.ts', '/src/jeu/interface/icones.ts', '/src/jeu/interface/chasse.ts', '/src/rendu/attelage/index.ts', '/src/rendu/env.ts', '/src/rendu/chantiers/affut.ts'].map(L));
      const entrees = catalogueComplet().sections.flatMap((s) => s.groupes.flatMap((g) => g.entrees));
      const trouver = (sources, id) => { const e = entrees.find((x) => sources.includes(x.source) && x.id === id); if (!e) throw new Error(`Pas de dessin : ${sources} ${id}`); return e; };
      const scene = (ctx, objets, b) => { const e = (cote * 0.92) / Math.max(b.x1 - b.x0, b.y1 - b.y0); ctx.setTransform(e, 0, 0, e, cote / 2 - ((b.x0 + b.x1) / 2) * e, cote / 2 - ((b.y0 + b.y1) / 2) * e); const env = envPourHeure(15, { pxParM: e }); for (const o of objets) { o.dessinerOmbre?.(ctx, env); o.dessiner(ctx, env); } ctx.setTransform(1, 0, 0, 1, 0, 0); };
      const col = Math.ceil(Math.sqrt(cles.length)); const planche = document.createElement('canvas'); planche.width = col * cote; planche.height = Math.ceil(cles.length / col) * cote; const P = planche.getContext('2d'); const ratees = [];
      for (const [i, cle] of cles.entries()) {
        const [genre, id, plus] = JSON.parse(cle); const c = document.createElement('canvas'); c.width = c.height = cote; const ctx = c.getContext('2d');
        try {
          if (genre === 'ressource') dessinerRessource(ctx, id, cote, { nuit: false });
          else if (genre === 'soif') dessinerImageSoif(ctx, id, cote, { nuit: false });
          else if (genre === 'outil') iconeOutil(id, plus)(ctx, cote, { nuit: false, usure: 0 });
          else if (genre === 'finition') dessinerFinition(c, id, false);
          else if (genre === 'garniture') dessinerVignette(c, trouver(['meuble'], id), 0, false, undefined, plus);
          else if (genre === 'royale') dessinerVignette(c, trouver(['meuble'], id), 0, false, undefined, undefined, plus);
          else if (genre === 'equipement') scene(ctx, id === 'araire' ? attelage.creerAraireAuRepos(4) : attelage.creerBrouette(4, { posee: true }), id === 'araire' ? { x0: -1.7, y0: -1.05, x1: 0.4, y1: 1.05 } : attelage.EMPRISE_BROUETTE);
          else if (genre === 'chasse' && id === 'affut') scene(ctx, creerAffut(4), { x0: -1.1, y0: -1.1, x1: 1.1, y1: 1.1 });
          else if (genre === 'chasse') {
            // Les armes n'ont pas de dessin peint : l'icône que montre la page Chasse, à l'encre.
            const s = icone(ICONE_EQUIPEMENT[id]); const hote = document.createElement('div'); hote.className = 'icone'; hote.style.color = '#2a1a16'; hote.append(s); document.body.append(hote);
            const st = getComputedStyle(s); s.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); s.setAttribute('width', cote); s.setAttribute('height', cote); s.setAttribute('style', `color:#2a1a16;fill:${st.fill === 'rgb(0, 0, 0)' ? 'none' : st.fill};stroke:#2a1a16;stroke-width:${st.strokeWidth === '1px' ? 1.8 : st.strokeWidth};stroke-linecap:round;stroke-linejoin:round`);
            const im = new Image(); im.src = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(s))}`; await im.decode(); ctx.drawImage(im, cote * 0.1, cote * 0.1, cote * 0.8, cote * 0.8); hote.remove();
          } else dessinerVignette(c, trouver(genre === 'dehors' ? ['mobilier', 'exterieur'] : [genre], id), genre === 'structure' && typeof plus === 'number' ? plus : 0, false);
        } catch (e) { ratees.push(`${cle} : ${e.message}`); }
        P.drawImage(c, (i % col) * cote, Math.floor(i / col) * cote);
      }
      return { col, cote, ratees, donnees: planche.toDataURL('image/webp', 0.86), l: planche.width, h: planche.height };
    }, { cles, cote });
  } finally { await navigateur.close(); await serveur.close(); }
}
