/**
 * Vérifie la page faite : node outils-carte/verifier.mjs. Trois chaînes comptées À LA MAIN d'après les tables du jeu, le toucher, la recherche, les filtres, quatre écrans.
 */
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url); let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node-tools/node_modules/playwright')); }
const url = new URL('carte-fabrications.html', import.meta.url).href; const dossier = process.argv[2];
const fautes = []; let n = 0; const vrai = (x, t) => { n++; if (!x) fautes.push(t); };
const egal = (a, b, t) => vrai(Math.abs((a ?? 0) - b) < 1e-4, `${t} : ${a} au lieu de ${b}`);

/** Comptes faits à la main, recette par recette (`RECETTES_FOUR`, `RECETTES_MEUBLES`, `SCIAGE`, `PIERRES`). */
const MAIN = [
  // 20 miches : 2 farine (4 blé chacune) et 2 bûches.
  { id: 'r:pain', nom: 'pain', bruts: { 'r:ble': 0.4, 'r:bois': 0.1 }, heures: 0.65, lit: ['r:ble', 'r:bois', 'r:farine', 'a:meule_bras', 'a:four_banal'], eteint: ['r:argile', 'a:cuve_biere'] },
  // 3 or (24 minerais et 4 de feu en font 2) et 2 émeraudes (12 brutes chacune) ; 12 bûches font 26 charbons.
  { id: 'r:bijoux_couronne', nom: 'couronne à', bruts: { 'r:minerai_or': 36, 'r:emeraude_brute': 24, 'r:bois': (6 / 26) * 12 }, heures: 60 + 1.5 * 3 + 8 + (6 / 26) * 4.5, lit: ['r:or', 'r:emeraude', 'r:charbon_bois', 'a:etabli_orfevre', 'a:four_fondeur', 'a:degrossir', 'a:meule_charbon'], eteint: ['r:argent', 'r:diamant', 'a:bas_fourneau'] },
  // 40 planches (20 bûches), 6 clous (1 fer et 2 de feu), 2 cuivres, 14 tissus (14 fils, 11,2 laines), 6 laines ; en tout 4 de feu.
  { id: 'm:lit_colonnes', nom: 'lit à colonnes', bruts: { 'r:bois': 20 + (4 / 26) * 12, 'r:minerai_fer': 4, 'r:minerai_cuivre': 9, 'r:laine': 17.2, 'r:cire': 4, 'r:teinture': 4, 'r:plumes': 10 }, lit: ['r:planches', 'r:clous', 'r:tissu', 'r:fil', 'a:rouet', 'a:metier_tisser', 'a:enclume', 'a:scier', 'r:teinture'], eteint: ['r:lin', 'r:or', 'r:bois_precieux'] },
];
const ECRANS = [[360, 780], [412, 915], [780, 360], [1366, 768]];
const navigateur = await chromium.launch();
await Promise.all(ECRANS.map(async ([l, h]) => {
  const e = `${l}×${h}`; const tel = l < 900; const page = await navigateur.newPage({ viewport: { width: l, height: h }, hasTouch: tel, isMobile: tel });
  page.setDefaultTimeout(4000); page.on('pageerror', (x) => fautes.push(`${e} erreur : ${x.message}`)); page.on('console', (m) => ['error', 'warning'].includes(m.type()) && fautes.push(`${e} console : ${m.text()}`));
  page.on('request', (r) => { if (!/^(data|blob|file):/.test(r.url())) fautes.push(`${e} réseau : ${r.url()}`); });
  await page.goto(url); await page.waitForTimeout(300);
  const toucher = (s) => (tel ? page.tap(s) : page.click(s)); const photo = (t) => dossier && page.screenshot({ path: `${dossier}/${l}-${t}.png` });
  const deborde = async (t) => { const x = await page.evaluate(() => { const d = document.documentElement; const w = innerWidth; const l = [...document.querySelectorAll('button,input:not([type=checkbox]),select,h1,h2,h3,p,small,b')].filter((x) => { const r = x.getBoundingClientRect(); return r.width && r.height && (r.right > w + 1 || r.left < -1); }).map((x) => x.textContent.slice(0, 40)); return { large: d.scrollWidth > w, l }; }); vrai(!x.large && !x.l.length, `${e} ${t} déborde : ${x.l.slice(0, 3)}`); };
  const petits = async (t) => { const x = await page.evaluate(() => [...document.querySelectorAll('button,select,input[type=search],input[type=number],label.inter')].filter((x) => { const r = x.getBoundingClientRect(); return r.width && (r.height < 43.5 || r.width < 43.5); }).map((x) => x.outerHTML.slice(0, 80))); vrai(!x.length, `${e} ${t} trop petit : ${x.slice(0, 3)}`); };
  await photo('carte'); await deborde('carte');
  const famille = async (f) => { if (tel) await toucher('#bouton-filtres'); await deborde('filtres'); await petits('filtres'); await toucher(`[data-fam=${f}]`); await page.waitForTimeout(80); };
  // Chercher, puis lire ce qui s'allume et les totaux.
  for (const c of MAIN) {
    await page.fill('#chercher', c.nom); await page.press('#chercher', 'Enter'); await page.waitForTimeout(120);
    const r = await page.evaluate((id) => ({ sel: carte.etat.sel, t: carte.totaux(id, 1), n: carte.allume() ?? {} }), c.id);
    vrai(r.sel === c.id, `${e} « ${c.nom} » trouve ${r.sel}`);
    for (const [m, q] of Object.entries(c.bruts)) egal(r.t.bruts[m], q, `${c.nom} ${m}`); vrai(Object.keys(r.t.bruts).length === Object.keys(c.bruts).length, `${c.nom} : matières ${Object.keys(r.t.bruts)}`); if (c.heures) egal(r.t.heures, c.heures, `${c.nom} heures`);
    const la = Object.entries(r.n).map(([k, v]) => [k.split('#')[0], v]); for (const x of c.lit) vrai(la.some(([k, v]) => k === x && v === 'am'), `${e} ${c.nom} : ${x} n’est pas allumé`); for (const x of c.eteint) vrai(!la.some(([k]) => k === x), `${e} ${c.nom} : ${x} est allumé à tort`);
    await deborde(`fiche ${c.nom}`); await petits(`fiche ${c.nom}`); await photo(`fiche-${c.id.slice(2)}`);
    await toucher(`[data-chaine="${c.id}"]`); await page.waitForTimeout(80); await deborde(`chaîne ${c.nom}`); await petits(`chaîne ${c.nom}`); await photo(`chaine-${c.id.slice(2)}`); await toucher('[data-vue=carte]');
  }
  // Toucher le dessin lui-même : le charbon de bois, dans la famille Métal.
  await famille('metal'); await page.evaluate(() => document.getElementById('tout-voir').click()); await page.waitForTimeout(100);
  const z = await page.evaluate(() => carte.ou('r:or')); if (tel) await page.touchscreen.tap(...z); else await page.mouse.click(...z); await page.waitForTimeout(150);
  const s = await page.evaluate(() => [carte.etat.sel, carte.allume()]); vrai(s[0] === 'r:or', `${e} toucher l’or choisit ${s[0]}`); vrai(s[1]?.['r:minerai_or'] === 'am', `${e} l’or n’allume pas son minerai`);
  // Glisser ne choisit rien, et déplace.
  if (!tel) { await page.keyboard.press('Escape'); const a = await page.evaluate(() => carte.ou('r:or')); await page.mouse.move(a[0], a[1]); await page.mouse.down(); await page.mouse.move(a[0] + 80, a[1] + 30, { steps: 5 }); await page.mouse.up(); const b = await page.evaluate(() => [carte.ou('r:or'), carte.etat.sel]); vrai(Math.abs(b[0][0] - a[0] - 80) < 8 && !b[1], `${e} glisser : ${a} → ${b}`); const d0 = await page.evaluate(() => carte.ou('r:or')[0] - carte.ou('r:minerai_or')[0]); await page.mouse.wheel(0, -400); await page.waitForTimeout(80); vrai(await page.evaluate(() => carte.ou('r:or')[0] - carte.ou('r:minerai_or')[0]) > d0 * 1.3, `${e} molette sans effet`); } else {
    const c = await page.context().newCDPSession(page); const d0 = await page.evaluate(() => carte.ou('r:or')[0] - carte.ou('r:minerai_or')[0]); const [x, y] = [l * (h < 480 ? 0.25 : 0.5), 230]; const p = (k) => [{ x: x - k, y, id: 1 }, { x: x + k, y, id: 2 }];
    await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: p(20) }); for (const k of [30, 40, 50]) await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: p(k) }); await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); vrai(await page.evaluate(() => carte.ou('r:or')[0] - carte.ou('r:minerai_or')[0]) > d0 * 1.8, `${e} pincer sans effet`);
  }
  // Les filtres.
  await famille('tout'); const vus = () => page.evaluate(() => carte.visibles()); const tout = await vus(); vrai(tout.includes('r:vin') && tout.includes('a:pressoir') && tout.includes('m:trone'), `${e} il manque des choses`); vrai(!tout.some((x) => x.startsWith('i:')), `${e} idées montrées sans les demander`);
  if (tel) await toucher('#bouton-filtres'); await toucher('#idees'); vrai((await vus()).filter((x) => x.startsWith('i:')).length === 7, `${e} les sept idées`);
  await toucher('#ch6'); const sans = await vus(); vrai(!sans.some((x) => /^r:(vin|raisin|livres|bijoux|habits_)|pressoir|four_verrier|a:petite_serre/.test(x)) && sans.includes('r:verre') && sans.includes('r:pain'), `${e} chapitre 6 mal caché : ${sans.filter((x) => /^r:(vin|raisin|livres|bijoux|habits_)|pressoir|four_verrier/.test(x))}`); await toucher('#ch6'); await toucher('#idees');
  await page.fill('#niveau', '5'); const bas = await page.evaluate(() => carte.visibles().filter((x) => !x.startsWith('a:')).map((x) => carte.donnees.choses[x].niv)); vrai(bas.length > 20 && Math.max(...bas) <= 5, `${e} niveau 5 : ${Math.max(...bas)}`); await photo('niveau5'); await page.fill('#niveau', '30');
  // Le retour du créateur : les planches vont aux ouvrages et aux ateliers ; la cuve à bière dit de quoi elle est bâtie, et ce qu'elle brûle.
  if (await page.isVisible('#filtres.ouvert').catch(() => false)) await toucher('#bouton-filtres');
  await page.fill('#chercher', 'planches'); await page.press('#chercher', 'Enter'); await page.waitForTimeout(100); const pl = await page.evaluate(() => [carte.etat.sel, Object.keys(carte.allume())]); vrai(pl[0] === 'r:planches', `${e} planches : ${pl[0]}`); for (const x of ['cloison:pierre', 'toit:bardeaux', 'sol:bois', 'ouv:porte_cloutee', 'ouv:fenetre_croisillons', 'pont:bois', 'm:lit_colonnes', 'a:cuve_biere', 'a:metier_tisser', 'a:rouet', 'maison:maison_artisan']) vrai(pl[1].includes(x), `${e} planches n’allume pas ${x}`); await photo('planches');
  await page.evaluate(() => { document.querySelector('[data-fermer]').click(); }); await photo('legende'); const avantS = await page.evaluate(() => carte.liens().length); await toucher('[data-sorte=batir]'); const sansB = await page.evaluate(() => carte.liens().map((x) => x[2])); vrai(sansB.length < avantS && !sansB.includes('batir'), `${e} cacher « bâtir »`); await toucher('[data-sorte=batir]'); await petits('légende'); await deborde('légende');
  await page.fill('#chercher', 'cuve à bière'); await page.press('#chercher', 'Enter'); await page.waitForTimeout(100); const cb = await page.textContent('#fiche'); vrai(/Pour bâtir : cuve à bière/.test(cb) && /4 planches/.test(cb) && /12 gerbes de blé \+ 4 bûches/.test(cb), `${e} fiche de la cuve : ${cb.slice(0, 200)}`); await photo('cuve');
  await toucher('[data-vue=chaine]'); await page.fill('#chercher', "maison d'artisan"); await page.press('#chercher', 'Enter'); await page.waitForTimeout(80); const ma = await page.evaluate(() => { const li = [...document.querySelectorAll('.arbre li')].find((x) => /planches/.test(x.querySelector(':scope > .noeud b').textContent)); return [document.querySelector('#ouvrage h2').textContent, li?.querySelector(':scope > ul .noeud b')?.textContent]; }); vrai(/artisan/.test(ma[0]) && /bûche/.test(ma[1] ?? ''), `${e} maison → planches → bois : ${ma}`); await deborde('chaîne maison'); await photo('maison'); await toucher('[data-vue=carte]');
  // Changer de façon change les totaux ; puis « Ce qu'elle révèle ».
  await toucher('[data-vue=chaine]'); await page.evaluate(() => { document.querySelector('[data-chaine="r:tissu"]').click(); }); await page.selectOption('[data-choix="r:tissu"]', 'tissu_lin'); egal((await page.evaluate(() => carte.totaux('r:tissu', 1))).bruts['r:lin'], 1, 'tissu de lin'); await page.evaluate(() => document.querySelector('[data-plusmoins="1"]').click()); vrai((await page.textContent('#ouvrage .total')).includes('2 bottes de lin'), `${e} combien`);
  await toucher('[data-vue=savoir]'); await deborde('révèle'); await petits('révèle'); await photo('revele'); await page.evaluate(() => document.querySelector('#vue-savoir .rang[data-montrer]').click()); await page.waitForTimeout(80); vrai((await page.evaluate(() => carte.etat.sel)) === 'r:teinture', `${e} révèle → carte`);
  // Chaque chose et chaque atelier ouvre sa fiche et sa chaîne sans erreur.
  if (l === 1366) { const x = await page.evaluate(() => { const f = []; const { choses, ateliers } = carte.donnees; for (const id of [...Object.keys(choses), ...Object.keys(ateliers)]) { if (id.startsWith('i:')) continue; const b = document.createElement('button'); b.dataset.montrer = id; document.body.append(b); b.click(); b.remove(); if (carte.etat.sel !== id) f.push(id); const t = document.getElementById('fiche').textContent; if (/undefined|NaN|Infinity|\[object/.test(t)) f.push(`${id} : ${t.slice(0, 200)}`); const s = document.querySelector(`#fiche [data-chaine="${id}"]`); if (s) { s.click(); const u = document.getElementById('ouvrage').textContent; if (/undefined|NaN|Infinity|\[object/.test(u)) f.push(`chaîne ${id}`); } } return f; }); vrai(!x.length, `fiches : ${x.slice(0, 5)}`); }
}));
await navigateur.close();
console.log(`${n} contrôles, ${fautes.length} faute${fautes.length > 1 ? 's' : ''}`); for (const f of new Set(fautes)) console.log(' -', f); process.exitCode = fautes.length ? 1 : 0;
