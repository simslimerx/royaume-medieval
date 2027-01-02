/**
 * Le jeu qui ne démarre pas : garde de `jeu.html` et service worker, au vrai navigateur, pannes provoquées.
 *   npm run demarrage:essai
 * Une rafale d'ouvertures, un réseau lent, des fichiers abîmés ; combien de rechargements (jamais plus de deux de suite), ce que dit l'écran, et la partie, identique à l'octet dans chaque cas.
 */
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { build } from 'vite';
import { chargerPlaywright } from './capture-pages.mjs';

const travail = mkdtempSync(join(tmpdir(), 'essai-demarrage-'));
const SOUS = '/royaume-medieval/';
let faits = 0;
const verifier = (vrai, quoi) => {
  if (!vrai) throw new Error(`Attendu : ${quoi}`);
  faits++;
  console.log(`  ok  ${quoi}`);
};
async function construire(nom) {
  const dossier = join(travail, nom);
  process.env.GITHUB_SHA = nom.padEnd(7, '0');
  // Sur GitHub, le numéro d'envoi remplacerait ce nom dans la version.
  delete process.env.GITHUB_RUN_NUMBER;
  // Une constante de plus dans le programme : son fichier change de nom, comme à une vraie mise en ligne.
  await build({ logLevel: 'error', build: { outDir: dossier, emptyOutDir: true }, plugins: [{ name: 'marque', transform: (code, id) => (id.endsWith('src/jeu/main.ts') ? `${code}\nObject.assign(window, { marqueEssai: ${JSON.stringify(nom)} });` : null) }] });
  return dossier;
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
let dossier = '';
/** Ajouté à la fin du service worker : la panne du cas en cours. */
let ajout = '';
/** Octets par seconde, pour tout le site ; 0 : aussi vite que possible. */
let debit = 0;
/** Répond à la place du serveur ; rend vrai si c'est fait. */
let detour = () => false;
let pages = 0;
let enCours = 0;
const reseau = createServer((req, res) => {
  const nom = new URL(req.url, 'http://x').pathname.slice(SOUS.length) || 'index.html';
  if (detour(nom, res)) return;
  const f = join(dossier, nom);
  if (!existsSync(f) || !statSync(f).isFile()) return void res.writeHead(404).end();
  const octets = readFileSync(f);
  // Compressé, comme sur GitHub Pages : la taille reçue n'est pas celle du fichier.
  const serre = /\.(html|js|css)$/.test(f);
  const corps = nom === 'sw.js' ? Buffer.from(octets + ajout) : octets;
  res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream', 'cache-control': 'max-age=600', ...(serre && { 'content-encoding': 'gzip' }) });
  const envoi = serre ? gzipSync(corps, { level: 1 }) : corps;
  if (!debit) return void res.end(envoi);
  // Tous les fichiers se partagent la ligne.
  let fait = 0;
  enCours++;
  const suite = () => {
    if (res.destroyed) return void enCours--;
    if (fait >= envoi.length) { enCours--; return void res.end(); }
    const bout = Math.max(200, Math.round(debit / 10 / enCours));
    res.write(envoi.subarray(fait, (fait += bout)));
    setTimeout(suite, 100);
  };
  setTimeout(suite, 400);
});
let port = 0;
const ouvrirReseau = () => new Promise((ok) => reseau.listen(port, '127.0.0.1', () => { port = reseau.address().port; ok(); }));
const couperReseau = () => new Promise((ok) => { reseau.close(ok); reseau.closeAllConnections(); });

/** Le service worker d'avant : il donne ce qui est gardé sans le regarder. */
const CREDULE = '\ndonner = async (e, f) => { for (const n of (await nosCaches()).reverse()) { const r = await caches.match(adresse(f), { cacheName: n }); if (r) return r; } return fetch(e.request); };';
/** Une fois la panne allumée (`casser`), la lecture du programme se coupe à mi-chemin, pour les `fois` premières pages. */
const casser = (p) => p.evaluate(async () => void (await caches.open('panne')));
const coupe = (fois, motif = 'assets/jeu-.*js$') => `\n{ const vrai = donner; const pages = []; const encore = (id) => { if (!pages.includes(id)) pages.push(id); return pages.indexOf(id) < ${fois}; }; donner = async (e, f) => { const r = await vrai(e, f); if (!(await caches.has('panne')) || !/${motif.replaceAll('/', '\\/')}/.test(f) || !encore(e.clientId)) return r; const b = new Uint8Array(await r.arrayBuffer()); return new Response(new ReadableStream({ start(c) { c.enqueue(b.slice(0, b.length >> 1)); }, pull(c) { c.error(new Error('coupé')); } }), { headers: r.headers }); }; }`;

const navigateur = await chargerPlaywright().chromium.launch();
/** Tout ce que le navigateur garde du joueur, octet pour octet. */
const parties = (p) => p.evaluate(async () => {
  const dire = (v) => (v instanceof ArrayBuffer || ArrayBuffer.isView(v) ? `o:${[...new Uint8Array(v.buffer ?? v)].join()}` : v instanceof Map ? ['map', ...v].map(dire) : Array.isArray(v) ? v.map(dire) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, dire(x)])) : v === undefined ? 'rien' : v);
  const tout = { local: Object.fromEntries(Object.keys(localStorage).sort().map((k) => [k, localStorage.getItem(k)])) };
  for (const { name } of await indexedDB.databases()) {
    const b = await new Promise((ok, non) => { const r = indexedDB.open(name); r.onsuccess = () => ok(r.result); r.onerror = () => non(r.error); });
    for (const m of b.objectStoreNames) {
      const lire = (quoi) => new Promise((ok, non) => { const r = b.transaction(m).objectStore(m)[quoi](); r.onsuccess = () => ok(r.result); r.onerror = () => non(r.error); });
      tout[`${name}/${m}`] = [dire(await lire('getAllKeys')), dire(await lire('getAll'))];
    }
    b.close();
  }
  return JSON.stringify(tout);
});
const abimer = (p, comment) => p.evaluate(async (x) => {
  let n = 0;
  for (const nom of await caches.keys()) {
    const c = await caches.open(nom);
    for (const r of await c.keys()) if (/assets\/jeu-.*js$/.test(r.url)) {
      const b = await (await c.match(r)).arrayBuffer();
      await c.put(r, new Response(x === 'vide' ? '' : b.slice(0, b.byteLength >> 1), { headers: { 'content-type': 'text/javascript' } }));
      n++;
    }
  }
  return n;
}, comment);
const gardes = (p) => p.evaluate(async () => { const l = []; for (const nom of (await caches.keys()).filter((n) => n.startsWith('royaume '))) { const c = await caches.open(nom); for (const r of await c.keys()) l.push(`${nom.slice(-7)} ${r.url.split('/').pop()} ${(await (await c.match(r)).arrayBuffer()).byteLength}`); } return l.sort().join('\n'); });
const parti = (p, ms = 20000) => p.waitForFunction(() => window.marqueEssai && document.querySelector('.accueil[data-lu="oui"]'), null, { timeout: ms }).then(() => p.evaluate(() => window.marqueEssai));
const message = (p, quoi, ms = 20000) => p.waitForFunction((x) => document.querySelector('#attente button') && new RegExp(x).test(document.querySelector('#attente').textContent), quoi, { timeout: ms }).then(() => p.locator('#attente').innerText());

/** Une visite, une partie commencée puis quittée, et le service worker en place. */
async function joueur(o = {}) {
  ajout = o.ajout ?? '';
  detour = () => false;
  debit = 0;
  dossier = o.version ?? v1;
  const contexte = await navigateur.newContext({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true, locale: 'fr-FR' });
  let p = await contexte.newPage();
  await p.goto(`${base}jeu.html`);
  await parti(p, 60000);
  await p.locator('.entree').filter({ has: p.locator('b', { hasText: 'Atelier' }) }).first().click();
  await p.waitForFunction(() => window.jeu?.moteur, null, { timeout: 60000 });
  await p.evaluate(() => { const { partie } = window.jeu.session; partie.reglerVitesse(0); partie.reglerHeure(9.75); });
  await p.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated', null, { timeout: 30000 });
  if (o.pays) {
    // Un vrai pays, avec ses gens et ses réserves.
    await p.goto(`${base}jeu.html`);
    await parti(p, 60000);
    await p.locator('.entree').filter({ has: p.locator('b', { hasText: 'Nouveau pays' }) }).first().click();
    await p.locator('#nom-pays').fill('Clairval');
    await p.locator('.entree').filter({ hasText: 'Petit pays' }).click();
    await p.locator('.creer').click();
    await p.waitForFunction(() => window.jeu?.session?.partie.etat.carte, null, { timeout: 90000 });
    await p.waitForTimeout(3000);
  }
  await p.goto(base);
  await p.waitForTimeout(700);
  // Une page neuve : l'ancienne garde en mémoire les scripts qu'elle vient de lire, et ne les redemanderait pas.
  await p.close();
  p = await contexte.newPage();
  p.on('framenavigated', (f) => { if (f === p.mainFrame() && f.url().endsWith('jeu.html')) pages++; });
  await p.goto(`${base}chapitres.html`);
  const avant = await parties(p);
  verifier(avant.length > 500, `une partie est rangée (${avant.length} signes : ${Object.entries(JSON.parse(avant)).map(([k, v]) => `${k} ${JSON.stringify(v).length}`).join(', ')})`);
  return { contexte, p, avant, memePartie: async (quoi) => verifier((await parties(p)) === avant, `${quoi} : la partie est identique à l'octet`) };
}
/** Ouvre le jeu ; compte les chargements de sa page. */
const lancer = async (p) => { pages = 0; await p.goto(`${base}jeu.html`).catch(() => {}); };
/** Plus rien ne bouge : le nombre de chargements reste le même. */
const calme = async (p, n, quoi) => { const vus = pages; await p.waitForTimeout(6000); verifier(pages === vus && vus === n, `${quoi} : ${n - 1} rechargement(s), puis plus aucun (${pages} chargements)`); };

let v1;
let v2;
let base = '';
try {
  v1 = await construire('aaaaaaa');
  await new Promise((ok) => setTimeout(ok, 1100));
  v2 = await construire('bbbbbbb');
  await ouvrirReseau();
  base = `http://127.0.0.1:${port}${SOUS}`;
  const jeuDe = (d) => readdirSync(join(d, 'assets')).find((f) => /^jeu-.*js$/.test(f));
  verifier(jeuDe(v1) !== jeuDe(v2), 'le programme change de nom d’une version à l’autre');

  console.log('Une rafale d’ouvertures, quatre pages à la fois');
  {
    // Sans panne provoquée. Le garde est mis de côté : il cacherait ce que l'on compte.
    const { contexte, memePartie } = await joueur();
    const TOURS = Number(process.env.TOURS ?? 60);
    const figees = [];
    for (let k = 0; k < TOURS; k++) await Promise.all(['jeu', 'catalogue', 'jeu', 'apercu-carte'].map(async (nom) => {
      const q = await contexte.newPage();
      await q.addInitScript(() => {
        sessionStorage.setItem('royaume-demarrage', '9');
        const r = navigator.serviceWorker.register.bind(navigator.serviceWorker);
        navigator.serviceWorker.register = (...a) => { window.programme = true; return r(...a); };
      });
      await q.goto(`${base}${nom}.html`, { waitUntil: 'commit' });
      await q.waitForFunction(() => window.programme, null, { timeout: 20000, polling: 100 }).catch(() => figees.push(nom));
      await q.close();
    }));
    verifier(!figees.length, `${TOURS * 4} ouvertures, aucune page figée (${figees.length} : ${figees.join(', ')})`);
    await memePartie('après la rafale');
    await contexte.close();
  }

  for (const motif of ['assets/jeu-.*js$', 'assets/moteur-.*js$']) {
    console.log(`Une lecture coupée, une fois (${motif})`);
    const { contexte, p, memePartie } = await joueur({ ajout: coupe(1, motif) });
    await casser(p);
    await lancer(p);
    verifier((await parti(p)) === 'aaaaaaa', 'le jeu démarre');
    await calme(p, 2, 'lecture coupée');
    verifier(await p.evaluate(() => sessionStorage.getItem('royaume-demarrage')) === null, 'le compteur est remis à zéro');
    await memePartie('après un rechargement');
    await contexte.close();
  }

  for (const comment of ['vide', 'tronque']) {
    let j = await joueur({ ajout: CREDULE, pays: true });
    console.log(`Un fichier gardé ${comment}, service worker d'avant`);
    verifier((await abimer(j.p, comment)) > 0, 'le fichier gardé est abîmé');
    ajout = '';
    await lancer(j.p);
    verifier((await parti(j.p, 60000)) === 'aaaaaaa', 'le jeu démarre');
    const vus = pages;
    verifier(vus <= 3, `en deux rechargements au plus (${vus} chargements)`);
    await calme(j.p, vus, 'fichier abîmé');
    await j.memePartie('après la reprise');
    await lancer(j.p);
    await parti(j.p);
    await calme(j.p, 1, 'fois suivante');
    await j.contexte.close();

    console.log(`Un fichier gardé ${comment}, service worker d'aujourd'hui`);
    j = await joueur();
    await abimer(j.p, comment);
    await lancer(j.p);
    await parti(j.p);
    await calme(j.p, 1, 'réparé sans que cela se voie');
    const taille = statSync(join(v1, 'assets', jeuDe(v1))).size;
    verifier((await gardes(j.p)).includes(`${jeuDe(v1)} ${taille}`), 'le fichier gardé est de nouveau entier');
    await j.memePartie('après réparation');

    console.log(`Un fichier gardé ${comment}, puis une mise à jour`);
    // Le fichier du moteur ne change pas de nom : c'est lui que l'on recopiait d'une version à l'autre.
    await j.p.evaluate(async (x) => { for (const nom of await caches.keys()) { const c = await caches.open(nom); for (const r of await c.keys()) if (/assets\/moteur-.*js$/.test(r.url)) await c.put(r, new Response(x === 'vide' ? '' : 'import', { headers: { 'content-type': 'text/javascript' } })); } }, comment);
    dossier = v2;
    await j.p.goto(base);
    // Installée, puis en place : c'est elle qui répond.
    for (let k = 0; ; k++) {
      const { version, attend } = await j.p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); const c = new MessageChannel(); const v = new Promise((ok) => { c.port1.onmessage = (e) => ok(e.data); setTimeout(ok, 1000, ''); }); r.active.postMessage('version', [c.port2]); return { version: await v, attend: !!r.installing || !!r.waiting }; });
      if (version.endsWith('bbbbbbb') && !attend) break;
      verifier(k < 60, `la nouvelle version s'installe (${version})`);
      await j.p.waitForTimeout(500);
    }
    const moteur = readdirSync(join(v2, 'assets')).find((f) => /^moteur-.*js$/.test(f));
    verifier((await gardes(j.p)).includes(`bbbbbbb ${moteur} ${statSync(join(v2, 'assets', moteur)).size}`), `la nouvelle version ne recopie pas le fichier abîmé (${(await gardes(j.p)).split('\n').filter((x) => x.includes('moteur')).join(' ; ')})`);
    await couperReseau();
    await lancer(j.p);
    verifier((await parti(j.p)) === 'bbbbbbb', 'elle démarre, même sans réseau');
    await j.memePartie('après la mise à jour');
    await j.contexte.close();
    await ouvrirReseau();
  }

  console.log('Un joueur déjà bloqué, quand cette version arrive');
  for (const reste of [true, false]) {
    // Sa version : un service worker crédule, le moteur gardé vide. Le moteur garde son nom dans la nouvelle version.
    const { p, contexte, memePartie } = await joueur({ ajout: CREDULE, pays: reste });
    await p.evaluate(async () => { for (const nom of await caches.keys()) { const c = await caches.open(nom); for (const r of await c.keys()) if (/assets\/moteur-.*js$/.test(r.url)) await c.put(r, new Response('', { headers: { 'content-type': 'text/javascript' } })); } });
    ajout = '';
    dossier = v2;
    // Il ouvre le jeu ; ou d'abord l'accueil, et la mise à jour a le temps de s'installer.
    if (!reste) { await p.goto(base); await p.waitForTimeout(4000); }
    await lancer(p);
    verifier((await parti(p, 40000)) === 'bbbbbbb', `le jeu démarre tout seul, ${reste ? 'ouvert directement' : 'après l’accueil'}`);
    verifier(pages <= 3, `en deux rechargements au plus (${pages} chargements)`);
    await p.waitForTimeout(5000);
    const moteur = readdirSync(join(v2, 'assets')).find((f) => /^moteur-.*js$/.test(f));
    const vus = (await gardes(p)).split('\n').filter((x) => x.includes(moteur));
    verifier(vus.some((x) => x === `bbbbbbb ${moteur} ${statSync(join(v2, 'assets', moteur)).size}`), `le fichier est entier dans la nouvelle version (${vus.join(' ; ')})`);
    await memePartie('débloqué');
    await couperReseau();
    await lancer(p);
    verifier((await parti(p)) === 'bbbbbbb', 'et il démarre ensuite sans réseau');
    await ouvrirReseau();
    await contexte.close();
  }

  console.log('Rien n’y fait');
  {
    const { p, contexte, memePartie } = await joueur({ ajout: coupe(1e9), pays: true });
    await casser(p);
    detour = (nom, res) => { if (!/assets\/jeu-.*js$/.test(nom)) return false; res.writeHead(500).end(); return true; };
    await lancer(p);
    const dit = await message(p, 'Un fichier du jeu est abîmé : on le reprend');
    await calme(p, 3, 'panne qui dure');
    verifier(/^Le jeu n’a pas pu démarrer\s+Tes parties ne sont pas touchées\. Un fichier du jeu est abîmé : on le reprend\.\s+Réessayer$/.test(dit) && (await p.locator('#attente button').count()) === 1, `un message et un bouton (${JSON.stringify(dit)})`);
    const b = await p.locator('#attente button').boundingBox();
    verifier(b.height >= 44 && b.x >= 0 && b.x + b.width <= 360, 'le bouton se touche facilement');
    await p.screenshot({ path: join(process.env.SORTIE ?? travail, 'demarrage-message.png') });
    await p.locator('#attente button').tap();
    await p.waitForTimeout(1500);
    await message(p, 'Un fichier du jeu est abîmé : on le reprend');
    await calme(p, 4, '« Réessayer », une fois');
    await memePartie('après trois échecs');
    await contexte.close();
  }

  console.log('Sans réseau');
  {
    const { p, contexte, memePartie } = await joueur({ pays: true });
    await abimer(p, 'vide');
    const avant = await gardes(p);
    await couperReseau();
    await lancer(p);
    const dit = await message(p, 'Vérifie ta connexion, puis réessaie', 60000);
    await calme(p, 3, 'mode avion');
    verifier((await gardes(p)) === avant, `aucun fichier gardé n'est perdu (${JSON.stringify(dit)})`);
    await p.locator('#attente button').tap();
    await p.waitForTimeout(1500);
    await message(p, 'Vérifie ta connexion, puis réessaie', 60000);
    await calme(p, 4, '« Réessayer » sans réseau, une fois');
    await memePartie('sans réseau');
    await ouvrirReseau();
    await p.locator('#attente button').tap();
    await p.waitForTimeout(1500);
    verifier((await parti(p)) === 'aaaaaaa', 'le réseau revenu, « Réessayer » lance le jeu');
    await memePartie('le réseau revenu');
    await contexte.close();
  }

  console.log('Sans compteur (rangement de la page interdit)');
  {
    const { p, contexte } = await joueur({ ajout: CREDULE });
    await abimer(p, 'vide');
    ajout = '';
    await p.addInitScript(() => Object.defineProperty(window, 'sessionStorage', { get() { throw new Error('interdit'); } }));
    await lancer(p);
    await message(p, 'Un fichier du jeu est abîmé : on le reprend');
    await calme(p, 1, 'sans compteur');
    await p.locator('#attente button').tap();
    await p.waitForTimeout(1000);
    verifier((await parti(p, 60000)) === 'aaaaaaa', '« Réessayer » lance le jeu');
    await contexte.close();
  }

  console.log('Réseau très lent (240 kbit/s, 400 ms), première visite');
  {
    ajout = '';
    detour = () => false;
    dossier = v1;
    const contexte = await navigateur.newContext({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true, locale: 'fr-FR' });
    const p = await contexte.newPage();
    p.on('framenavigated', (f) => { if (f === p.mainFrame() && f.url().endsWith('jeu.html')) pages++; });
    await p.addInitScript(() => { window.dits = []; setInterval(() => { const t = document.getElementById('attente')?.innerText.replace(/\s+/g, ' '); if (t && !window.dits.includes(t)) window.dits.push(t); }, 200); });
    debit = 30000;
    const debut = Date.now();
    pages = 0;
    await p.goto(`${base}jeu.html`, { waitUntil: 'commit', timeout: 60000 });
    verifier((await parti(p, 300000)) === 'aaaaaaa', `le jeu arrive et démarre (${Math.round((Date.now() - debut) / 1000)} s)`);
    const dits = await p.evaluate(() => window.dits);
    verifier(pages === 1 && dits.some((x) => /Le jeu arrive lentement/.test(x)) && !dits.some((x) => /Réessayer|pas pu/.test(x)), `on dit seulement qu’il est lent, et rien n’est repris (${JSON.stringify(dits)})`);
    debit = 0;
    await contexte.close();
  }

  console.log('Page fermée pendant qu’une version s’installe');
  {
    const { p, contexte, memePartie } = await joueur();
    const avant = (await gardes(p)).split('\n').length;
    dossier = v2;
    debit = 60000;
    await p.goto(`${base}jeu.html`, { waitUntil: 'commit' });
    await p.waitForTimeout(4000);
    await p.close();
    await new Promise((ok) => setTimeout(ok, 1000));
    await couperReseau();
    debit = 0;
    const q = await contexte.newPage();
    await q.goto(`${base}jeu.html`);
    verifier(['aaaaaaa', 'bbbbbbb'].includes(await parti(q)), 'sans réseau ensuite, le jeu démarre toujours');
    verifier((await gardes(q)).split('\n').filter((x) => x.startsWith('aaaaaaa')).length >= avant, 'aucun fichier gardé n’est perdu');
    await contexte.close();
    await ouvrirReseau();
    void memePartie;
  }

  console.log('Un fichier qui n’arrive jamais');
  {
    const { p, contexte, memePartie } = await joueur({ ajout: CREDULE });
    await p.evaluate(async () => { for (const n of await caches.keys()) await caches.delete(n); });
    const muets = [];
    detour = (nom, res) => { if (!/assets\/jeu-.*js$/.test(nom)) return false; muets.push([nom, res]); return true; };
    // Le navigateur a lui aussi sa réserve : on la vide.
    await (await contexte.newCDPSession(p)).send('Network.clearBrowserCache');
    pages = 0;
    void p.goto(`${base}jeu.html`, { timeout: 90000 }).catch(() => {});
    await p.waitForFunction(() => /Le jeu arrive lentement/.test(document.querySelector('#attente')?.textContent), null, { timeout: 45000 });
    verifier(pages === 1 && !(await p.locator('#attente button').count()), 'au bout de 30 s : il arrive lentement, sans bouton et sans recharger');
    detour = () => false;
    for (const [nom, res] of muets) { res.writeHead(200, { 'content-type': 'text/javascript' }); res.end(readFileSync(join(dossier, nom))); }
    verifier((await parti(p)) === 'aaaaaaa', 'le fichier arrive enfin : le jeu démarre, le message s’en va');
    await calme(p, 1, 'réseau lent');
    await memePartie('réseau lent');
    await contexte.close();

    // Deux minutes de plus sans rien recevoir : là, c'est une panne. L'horloge de la page avance plus vite.
    detour = (nom, res) => { if (!/assets\/jeu-.*js$/.test(nom)) return false; muets.push([nom, res]); return true; };
    const neuf = await navigateur.newContext({ serviceWorkers: 'block', viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true });
    const q = await neuf.newPage();
    await q.clock.install();
    void q.goto(`${base}jeu.html`, { timeout: 90000 }).catch(() => {});
    await q.waitForSelector('#attente');
    await q.waitForTimeout(1500);
    await q.clock.fastForward(31000);
    await q.waitForTimeout(500);
    await q.clock.fastForward(121000);
    await q.waitForTimeout(500);
    const dit = await q.locator('#attente').innerText();
    verifier(/Vérifie ta connexion, puis réessaie/.test(dit) && (await q.locator('#attente button').count()) === 1, `plus rien ne vient : le message et « Réessayer » (${JSON.stringify(dit)})`);
    detour = () => false;
    await neuf.close();
  }

  console.log('Pendant une mise en ligne');
  {
    const { p, contexte, memePartie } = await joueur();
    await lancer(p);
    await parti(p);
    dossier = v2;
    await p.evaluate(async () => void (await (await navigator.serviceWorker.getRegistration()).update()));
    await p.waitForSelector('.maj-royaume', { timeout: 30000 });
    verifier(pages === 1 && (await p.evaluate(() => window.marqueEssai)) === 'aaaaaaa', 'la page ouverte reste sur sa version et n’est pas rechargée');
    await p.reload();
    verifier((await parti(p)) === 'bbbbbbb', 'rechargée, elle prend la nouvelle');
    await memePartie('d’une version à l’autre');
    await contexte.close();

    // Le serveur donne encore l'ancienne page, mais plus ses fichiers : première visite, rien n'est gardé.
    dossier = v2;
    let vieilles = 1;
    const neuf = await navigateur.newContext({ serviceWorkers: 'block' });
    const q = await neuf.newPage();
    q.on('framenavigated', (f) => { if (f === q.mainFrame()) pages++; });
    detour = (nom, res) => { if (nom !== 'jeu.html' || vieilles-- <= 0) return false; res.writeHead(200, { 'content-type': 'text/html' }).end(readFileSync(join(v1, 'jeu.html'))); return true; };
    await lancer(q);
    verifier((await parti(q)) === 'bbbbbbb', 'ancienne page sans ses fichiers : elle se recharge et prend la nouvelle');
    await calme(q, 2, 'pendant une mise en ligne');
    await neuf.close();
  }
  console.log(`\n${faits} vérifications réussies.`);
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally {
  await navigateur.close();
  reseau.close();
  reseau.closeAllConnections();
  rmSync(travail, { recursive: true, force: true });
}
