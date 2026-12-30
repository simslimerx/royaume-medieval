/**
 * Captures et contrôles de la bande et de la page Royaume, hors du jeu.
 *   node src/jeu/interface/royaume/capture.mjs <dossier>
 */
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { createServer } from 'vite';

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = require('/opt/node-tools/node_modules/playwright'));
}
const sortie = resolve(process.argv[2] ?? '/tmp/royaume');
mkdirSync(sortie, { recursive: true });
const serveur = await createServer({ logLevel: 'error', server: { port: 6900 + (process.pid % 300), hmr: false, watch: null } });
await serveur.listen();
const base = `${serveur.resolvedUrls.local[0]}src/jeu/interface/royaume/essai.html`;
const navigateur = await chromium.launch();
const fautes = [];
const FORMATS = { 320: [320, 640], 360: [360, 740], 390: [390, 844], couche: [844, 390], ordinateur: [1366, 768] };
const VUES = [
  ['bande', 'exemple=campement'], ['bande-construire', 'exemple=campement&construire=1'], ['bande-nuit', 'exemple=campement&nuit=1'],
  ['aujourdhui', 'exemple=campement&page='], ['aujourdhui-debut', 'exemple=debut&page='], ['aujourdhui-hameau', 'exemple=hameau&page='], ['aujourdhui-nuit', 'exemple=hameau&page=&nuit=1'],
  ['reserves', 'exemple=hameau&page=Réserves'], ['gens', 'exemple=hameau&page=Gens'], ['logements', 'exemple=hameau&page=Logements'], ['commerce', 'exemple=hameau&page=Commerce'], ['atelier', 'exemple=atelier&page='],
  ['gens-village', 'exemple=village&page=Gens'], ['gens-village-nuit', 'exemple=village&page=Gens&nuit=1'], ['gens-seul', 'exemple=debut&page=Gens'],
  ['gens-travaux', 'exemple=village&page=Gens', ['gens-fiche/margot', 'travaux/margot']], ['gens-renvoyer', 'exemple=village&page=Gens', ['gens-fiche/aubin', 'renvoyer/aubin']], ['gens-avis', 'exemple=village&page=Gens', ['rangee/babillard/exemple-babillard', 'avis/exemple-babillard', 'avis-plus/bois', 'permanent/1']],
  ['commerce-vendre', 'exemple=village&page=Commerce&marchand=la', ['offre/vendre/bois', ...Array(8).fill('vendre/bois/plus'), 'offre/vendre/pierre', ...Array(3).fill('vendre/pierre/plus')]], ['commerce-vendre-nuit', 'exemple=village&page=Commerce&marchand=la&nuit=1', ['offre/vendre/bois', ...Array(4).fill('vendre/bois/plus')]],
  ['commerce-acheter', 'exemple=village&page=Commerce&marchand=la', ['sens/acheter']], ['commerce-attente', 'exemple=village&page=Commerce&marchand=absent'],
  ['lettre', 'exemple=campement&lettre=1'], ['recit', 'exemple=debut&recit=1'], ['recit-nuit', 'exemple=debut&recit=1&nuit=1'], ['lettre-nuit', 'exemple=campement&lettre=1&nuit=1'], ['lettre-entamee', 'exemple=campement&lettre=1&bon=150'], ['lettre-finie', 'exemple=campement&lettre=1&bon=0'],
];
try {
  for (const [format, [width, height]] of Object.entries(FORMATS)) {
    const page = await navigateur.newPage({ reducedMotion: 'reduce', viewport: { width, height }, deviceScaleFactor: 2, hasTouch: format !== 'ordinateur', isMobile: format !== 'ordinateur' });
    let ou = '';
    page.on('pageerror', (e) => fautes.push(`${ou} : ${e.stack}`));
    page.on('console', (m) => m.type() === 'error' && fautes.push(`${ou} : ${m.text()}`));
    for (const [nom, options, touches = []] of VUES) {
      ou = `${nom} ${format}`;
      await page.goto(`${base}?${options}`);
      await page.waitForSelector('body[data-pret]', { timeout: 120000 });
      for (const t of touches) await page.evaluate((cle) => { const b = document.querySelector(`[data-cle="${cle}"]`); if (b) b.click(); else window.essai.incidents.push(`pas de bouton ${cle}`); }, t);
      if (touches.length) await page.waitForTimeout(400);
      const constat = await page.evaluate(() => {
        const trop = [];
        const vus = (s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent);
        const c = document.querySelector('.contenu');
        if (c && c.scrollWidth > c.clientWidth) trop.push(`la page déborde de ${c.scrollWidth - c.clientWidth} px`);
        for (const e of vus('.haut > *, .case-res, .resume-r > div, .stock-r, .ligne-r, .mesure-r, .compte-r, .faits-std, .gestes-std, .offre-std, .paie-std, .actions-r, .puces-r, .parchemin, .parchemin footer > *')) {
          const r = e.getBoundingClientRect();
          if (r.right > innerWidth + 0.5 || r.left < -0.5) trop.push(`${e.className} sort de l'écran`);
          if (e.scrollWidth > e.clientWidth + 1) trop.push(`${e.className} trop étroit : ${e.textContent.slice(0, 40)}`);
        }
        const page = document.querySelector('.voile-lettre:not([hidden])') ?? document.querySelector('.royaume:not([hidden])');
        for (const b of vus('button').filter((x) => !page || page.contains(x))) {
          const r = b.getBoundingClientRect();
          if (r.height < 43.5 || r.width < 39.5) trop.push(`bouton trop petit (${Math.round(r.width)} × ${Math.round(r.height)}) : ${b.textContent}`);
        }
        const papier = document.querySelector('.parchemin');
        if (papier) {
          const r = papier.getBoundingClientRect();
          if (r.top < 0 || r.bottom > innerHeight) trop.push('la lettre sort de l’écran');
          if (document.querySelector('.texte-lettre').clientHeight < 90) trop.push('trop peu de place pour lire');
        }
        return [...trop, ...window.essai.incidents];
      });
      fautes.push(...constat.map((x) => `${ou} : ${x}`));
      await page.screenshot({ path: join(sortie, `${nom}-${format}.png`) });
      if (['aujourdhui-hameau', 'gens-village', 'commerce-vendre'].includes(nom) && ['390', 'ordinateur'].includes(format)) {
        // La page entière, sans défiler.
        const h = await page.evaluate(() => { const c = document.querySelector('.contenu'); return Math.ceil(innerHeight + c.scrollHeight - c.clientHeight); });
        await page.setViewportSize({ width, height: h });
        await page.waitForTimeout(200);
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        await page.screenshot({ path: join(sortie, `${nom}-${format}-entiere.png`) });
        await page.setViewportSize({ width, height });
      }
    }
    // Les gestes : toucher la bande, voir un endroit, revenir ; et la page qui vit sans clignoter.
    ou = `gestes ${format}`;
    const verifier = (oui, quoi) => { if (!oui) fautes.push(`${ou} : ${quoi}`); };
    await page.goto(`${base}?exemple=hameau&vivre=1`);
    await page.waitForSelector('body[data-pret]', { timeout: 120000 });
    await page.click('.bande-res');
    verifier(await page.locator('.royaume .onglets [aria-pressed=true]').textContent() === 'Réserves', 'la bande n’ouvre pas les réserves');
    verifier(await page.evaluate(() => window.essai.page.reculer()), 'reculer ne revient pas au premier onglet');
    verifier(!(await page.evaluate(() => window.essai.page.reculer())), 'reculer depuis le premier onglet devrait fermer');
    const pose = await page.evaluate(() => { const c = document.querySelector('.contenu'); c.scrollTop = 150; return c.scrollTop; });
    await page.waitForTimeout(2600);
    const haut = await page.evaluate(() => { const c = document.querySelector('.contenu'); return [c.scrollTop, Math.min(150, c.scrollHeight - c.clientHeight)]; });
    // Une page qui s'allonge entre-temps garde sa place ; une page qui raccourcit s'arrête à son bout.
    haut[1] = Math.min(haut[1], pose);
    // Sur un grand écran, la page défile à peine : une ligne de moins la ramène en haut.
    if (pose === 150) verifier(Math.abs(haut[0] - haut[1]) <= 1, `la page a sauté : ${haut}`);
    const voir = page.locator('.royaume .geste-r[data-cle^="ouvrage/"]').first();
    await voir.focus();
    await page.waitForTimeout(2200);
    verifier(await page.evaluate(() => document.activeElement?.className.startsWith('geste-r')), 'le bouton perd le clavier quand la page se met à jour');
    await voir.click();
    verifier(await page.evaluate(() => !!window.essai.montre && document.querySelector('.royaume').hidden), '« Voir » ne ferme pas la page ou ne donne pas d’endroit');
    // La lettre : l'annonce y mène, l'ouvrir la marque lue, le bouton mène au terrain, et on peut la relire.
    await page.goto(`${base}?exemple=campement&page=`);
    await page.waitForSelector('body[data-pret]', { timeout: 120000 });
    await page.click('.royaume .geste-r:text-is("Lire")');
    verifier(await page.evaluate(() => document.activeElement?.textContent === 'Choisir ma terre' && window.essai.etat.simulation.lettres[0].lue === true), 'la lettre ne s’ouvre pas ou n’est pas marquée lue');
    await page.mouse.click(3, height - 3);
    verifier(await page.locator('.parchemin').count() === 0, 'toucher à côté ne referme pas la lettre');
    await page.click('[data-cle="rangee/lettres"]');
    await page.waitForSelector('.royaume .geste-r:text-is("Relire")', { timeout: 5000 }).catch(() => verifier(false, 'on ne peut pas relire la lettre'));
    await page.click('.royaume .geste-r:text-is("Relire")');
    await page.click('.parchemin .principal');
    verifier(await page.evaluate(() => window.essai.terrain && document.querySelector('.voile-lettre').hidden), '« Choisir ma terre » ne mène pas au terrain');
    // Gens : engager, donner des travaux, afficher un avis. Commerce : vendre.
    await page.goto(`${base}?exemple=village&page=Gens&marchand=la`);
    await page.waitForSelector('body[data-pret]', { timeout: 120000 });
    const toucher = (cle) => page.click(`[data-cle="${cle}"]`);
    const qui = (id) => page.evaluate((x) => { const p = window.essai.etat.simulation.personnes.find((q) => q.id === x); return p && { statut: p.statut, salaire: p.contrat?.salaire, consignes: p.consignes.length }; }, id);
    await toucher('offre/perrin/plus');
    await toucher('offre/perrin/plus');
    await toucher('engager/perrin');
    verifier((await qui('perrin')).statut === 'solde' && (await qui('perrin')).salaire === 2, 'Perrin n’est pas engagé à 2 pièces');
    await toucher('gens-fiche/perrin');
    await toucher('travaux/perrin');
    await toucher('plus/bois');
    await toucher('plus/chantiers');
    await toucher('monter/1');
    await toucher('donner');
    verifier((await qui('perrin')).consignes === 2, 'les ordres permanents ne sont pas donnés');
    verifier(await page.evaluate(() => window.essai.etat.simulation.personnes.find((q) => q.id === 'perrin').consignes[0].travaux.includes('batir')), 'l’ordre des travaux est faux');
    await toucher('rangee/babillard/exemple-babillard');
    await toucher('avis/exemple-babillard');
    verifier(await page.evaluate(() => window.essai.page.reculer() && !!document.querySelector('[data-cle="avis/exemple-babillard"]')), 'Retour ne quitte pas l’écran de l’avis');
    await toucher('avis/exemple-babillard');
    await toucher('avis-plus/feux');
    await toucher('preparer');
    verifier(await page.evaluate(() => window.essai.etat.simulation.avis.length === 4), 'l’avis n’est pas préparé');
    await toucher('gens-fiche/margot');
    await toucher('renvoyer/margot');
    await toucher('oui/renvoyer/margot');
    verifier((await qui('margot')).statut === 'libre', 'Margot n’est pas renvoyée');
    await page.click('.royaume .onglets button:last-child');
    const avant = await page.evaluate(() => window.essai.etat.simulation.pieces);
    await toucher('offre/vendre/bois');
    await page.fill('[data-cle="vendre/bois/champ"]', '10');
    await page.press('[data-cle="vendre/bois/champ"]', 'Enter');
    await toucher('conclure');
    const [apres, bois] = await page.evaluate(() => [window.essai.etat.simulation.pieces, window.essai.etat.simulation.stocks[0].contenu.bois]);
    verifier(apres - avant === 15 && bois === 36, `vente de dix bûches : ${apres - avant} pièces, reste ${bois}`);
    await page.close();
  }
} finally {
  await navigateur.close();
  await serveur.close();
}
console.log(fautes.length ? fautes.join('\n') : 'Tout va bien.');
console.log(`Captures : ${sortie}`);
process.exit(fautes.length ? 1 : 0);
