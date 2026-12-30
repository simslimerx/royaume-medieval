/**
 * La fluidité d'une grande ville : les mêmes vues, avec 0, 15 et 35 familles, de près et de loin, à toutes les vitesses.
 *   node src/jeu/banc/essai-fluidite.mjs                                             tout, au téléphone et à l'ordinateur
 *   node src/jeu/banc/essai-fluidite.mjs --familles=0,35 --formats=telephone --vues=loin --vitesses=1 --duree=3 --tours=3
 *   … --detail            qui coûte quoi : temps propre de chaque étape d'une image, carte graphique comprise (elle finit son travail après chaque étape)
 *   … --profil            les fonctions les plus lourdes du fil principal
 *   … --photos=dossier    une image par ville et par vue, jeu en pause et à la même heure : pour comparer deux versions du dessin
 *   … --contre=../avant   mesure aussi le code d'une autre copie du dépôt, avec les mêmes villes, tour à tour ; --dossier : elle seule
 *   … --ciels=pluie,neige la même ville sous la pluie et la neige ; --heure=20 : le soir ; --depot=1 : des aires de dépôt pleines en plus
 *   … --memoire=4         la mémoire d'un téléphone ordinaire (Go) : le jeu y garde bien moins d'images
 * `35-sans` : la ville de 35 familles, dont on ne montre pas les gens (les maisons et les jardins restent). `0` : le même pays, sans rien des familles.
 *   … --fidele            l'écran refait par morceaux doit être, au point près, celui que l'on aurait refait en entier (code de sortie 1 sinon)
 * Le navigateur d'essai imite la carte graphique avec le processeur : seuls les écarts entre deux cas comptent, jamais les images par seconde d'un vrai téléphone.
 * Les villes préparées sont gardées dans node_modules/.cache : la première fois demande une à deux minutes, les suivantes rien.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build, createServer, preview } from 'vite';
import { chargerPlaywright } from '../../../scripts/capture-pages.mjs';

const options = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, ...v] = a.replace(/^--/, '').split('='); return [k, v.join('=')]; }));
const liste = (nom, defaut) => (options[nom] ?? defaut).split(',');
const familles = liste('familles', '0,15,35-sans,35');
const formats = liste('formats', 'telephone,ordinateur');
const vues = liste('vues', 'pres,loin');
const vitesses = liste('vitesses', '1,5,10').map(Number);
const ciels = liste('ciels', 'beau');
const depot = Number(options.depot ?? 0);
const duree = Number(options.duree ?? 3) * 1000;
const tours = Number(options.tours ?? 1);
const FORMATS = {
  telephone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR' },
  ordinateur: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: 'fr-FR' },
};
/** Largeur montrée (m) depuis le coin du pré. */
const VUES = { pres: 32, loin: 90 };

const { pre, textes } = await villes();
/** Les versions à mesurer : celle-ci, une autre copie, ou les deux à la suite sur la même machine (`--contre`). */
const versions = [...('contre' in options ? [{ nom: 'avant', ou: resolve(options.contre) }] : []), { nom: 'contre' in options ? 'après' : '', ou: resolve(options.dossier ?? '.') }];
const ici = process.cwd();
for (const v of versions) {
  v.dossier = mkdtempSync(join(tmpdir(), 'fluidite-'));
  process.chdir(v.ou);
  await build({ root: v.ou, logLevel: 'error', build: { outDir: v.dossier, emptyOutDir: true, ...('profil' in options && { minify: false }) } });
  v.serveur = await preview({ root: v.ou, logLevel: 'error', build: { outDir: v.dossier }, preview: { port: 7900 + (process.pid % 90) } });
  process.chdir(ici);
}
const navigateur = await chargerPlaywright().chromium.launch();
const releves = new Map();
let fautes = 0;
/** Une page par ville, format, ciel et version. */
const seaux = formats.flatMap((format) => familles.flatMap((ville) => ciels.flatMap((ciel) => versions.map((version) => ({ format, ville, ciel, version })))));
/** `--bavard` : où l'on en est, au fur et à mesure. */
const dire = (quoi) => { if ('bavard' in options) console.log(`  [${(performance.now() / 1000).toFixed(0)} s] ${quoi}`); };
const ENSEMBLE = Number(options.ensemble ?? 4);
try {
  // Ouvrir une ville prend bien plus de temps que la mesurer : plusieurs s'ouvrent ensemble, puis se mesurent chacune seule, les autres figées.
  for (let k = 0; k < seaux.length; k += ENSEMBLE) {
    const lot = seaux.slice(k, k + ENSEMBLE);
    await Promise.all(lot.map(ouvrir));
    dire('pages ouvertes');
    for (const vue of vues) {
      await Promise.all(lot.map((q) => cadrer(q, vue)));
      for (const q of lot) await figer(q, true);
      for (let tour = 0; tour < tours; tour++) for (const q of lot) await mesurer(q, vue);
      for (const q of lot) await figer(q, false);
    }
    await Promise.all(lot.map((q) => q.ctx.close()));
  }
} finally {
  await navigateur.close();
  for (const v of versions) {
    await v.serveur.close();
    rmSync(v.dossier, { recursive: true, force: true });
  }
}
const med = (l) => [...l].sort((a, b) => a - b)[Math.floor((l.length - 1) / 2)];
for (const [cle, l] of releves) {
  const m = (c) => med(l.map((x) => x[c]));
  console.log(`${cle.padEnd(42)} ${m('ips').toFixed(1).padStart(5)} images/s${l.length > 1 ? ` (${l.map((x) => x.ips.toFixed(0)).join(', ')})` : ''} ; fil principal ${m('moteur').toFixed(1)} ms de moteur + ${m('reste').toFixed(1)} ms de règles et d’interface ; ${m('vus').toFixed(0)} à l’écran (${m('directs').toFixed(0)} posés tels quels) ; ${m('surface').toFixed(0)} % de l’écran refait en ${m('morceaux').toFixed(0)} morceaux, ${m('appels').toFixed(0)} dessins ; ${m('entieres').toFixed(0)} % d’images entières ; ${m('attitudes').toFixed(1)} attitudes neuves par image`);
  if ('detail' in options) console.log(`    ${l[0].etapes.map(([n, t]) => `${n} ${t.toFixed(1)}`).join(' | ')}`);
}
process.exit(fautes ? 1 : 0);

async function ouvrir(q) {
  q.ctx = await navigateur.newContext(FORMATS[q.format]);
  const page = (q.page = await q.ctx.newPage());
  page.on('pageerror', (e) => { fautes++; console.error(e.stack); });
  // Une page figée ne demande plus d'images : elle ne prend rien à celle qu'on mesure. Pendant qu'elle se prépare, peu d'images : la machine est aux ouvriers.
  await page.addInitScript(() => {
    const vrai = window.requestAnimationFrame.bind(window);
    let gele = false;
    let file = [];
    window.requestAnimationFrame = (f) => (gele ? file.push(f) : window.lente ? setTimeout(() => window.requestAnimationFrame2(f), 80) : vrai(f));
    window.requestAnimationFrame2 = (f) => (gele ? file.push(f) : vrai(f));
    window.lente = true;
    window.geler = (g) => { gele = g; if (!g) { const l = file; file = []; l.forEach((f) => vrai(f)); } };
  });
  if (options.memoire) await page.addInitScript((x) => Object.defineProperty(navigator, 'deviceMemory', { get: () => x }), Number(options.memoire));
  await page.goto(`${q.version.serveur.resolvedUrls.local[0]}jeu.html`);
  await page.waitForSelector('.accueil[data-lu="oui"]', { timeout: 60000 });
  await page.locator('.entree').filter({ has: page.locator('b', { hasText: 'Reprendre une partie copiée' }) }).first().click();
  await page.locator('.dialogue textarea').fill(textes[`${q.ville.split('-')[0]}/${q.ciel}/${depot}`]);
  await page.locator('.dialogue .principal').click();
  await page.waitForFunction(() => window.jeu?.moteur, null, { timeout: 90000 });
  await page.evaluate(([sans, heure]) => {
    const { moteur: m, session: s } = window.jeu;
    s.partie.reglerVitesse(0);
    if (heure) s.partie.reglerHeure(heure);
    window.depart = s.partie.etat;
    if (m.ciel) m.ciel.regule = false;
    // Rien d'avance pour les vues voisines : ces préparatifs durent une demi-minute, et ne disent rien de la vue mesurée.
    m.prevoir = () => {};
    if (sans) { const vrai = m.lireGens; m.lireGens = function (...a) { return vrai.apply(this, a).filter((g) => !g.famille); }; }
  }, [q.ville.endsWith('sans'), Number(options.heure ?? 0)]);
  q.cdp = await q.ctx.newCDPSession(page);
}
function figer(q, g) { return q.page.evaluate((x) => window.geler(x), g); }

async function cadrer(q, vue) {
  await q.page.evaluate(() => { window.lente = true; });
  // Deux fois : à l'ouverture, le jeu amène encore la caméra vers le personnage.
  for (const pause of [900, 0]) {
    await q.page.evaluate(([p, g]) => { const { partie, camera } = window.jeu.session; partie.remplacer(window.depart); partie.reglerVitesse(0); camera.recadrer({ x0: p.x, y0: p.y, x1: p.x + g, y1: p.y + (g > 32 ? g : 20) }, { marge: 0, anime: false }); }, [pre, VUES[vue]]);
    await q.page.waitForTimeout(pause);
  }
  await calme(q.page);
  dire(`${q.ville} ${q.version.nom} ${vue} : tout est peint`);
  if (options.photos !== undefined) {
    mkdirSync(options.photos, { recursive: true });
    await q.page.screenshot({ path: join(options.photos, `${[q.format, q.ville, vue, q.ciel, q.version.nom].filter(Boolean).join('-')}.png`) });
  }
}

async function mesurer(q, vue) {
  const { page, cdp } = q;
  await page.evaluate(() => { window.lente = false; });
  await figer(q, false);
  // Un premier passage pour rien : les attitudes des gens se peignent, le code se compile.
  await page.evaluate(() => { const { partie } = window.jeu.session; partie.remplacer(window.depart); partie.reglerVitesse(1); });
  await page.waitForTimeout(2000);
  if ('fidele' in options) {
    await comparer(q, vue);
    return figer(q, true);
  }
  for (const v of vitesses) {
    // Chaque mesure part de la même minute.
    await page.evaluate((v) => { const { partie } = window.jeu.session; partie.remplacer(window.depart); partie.reglerVitesse(v); }, v);
    await page.waitForTimeout(700);
    if ('profil' in options) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.start'); }
    const r = await page.evaluate(relever, [duree, 'detail' in options]);
    const cle = `${q.format} ${q.ville} familles ${vue} ×${v}${q.ciel === 'beau' ? '' : ` ${q.ciel}`}${q.version.nom && ` ${q.version.nom}`}`;
    if ('profil' in options) montrerProfil(cle, (await cdp.send('Profiler.stop')).profile, r.n);
    if (!releves.has(cle)) releves.set(cle, []);
    releves.get(cle).push(r);
    dire(`${cle} : ${r.ips.toFixed(1)}`);
  }
  await page.evaluate(() => window.jeu.session.partie.reglerVitesse(0));
  await figer(q, true);
}

/**
 * Pendant que la ville vit, on relève l'écran après plusieurs images refaites par morceaux, puis on recompose la même image en entier : mêmes gens, même
 * lumière, même instant. Rien ne doit changer.
 */
async function comparer(q, vue) {
  for (const v of vitesses) {
    await q.page.evaluate((v) => { const { partie } = window.jeu.session; partie.remplacer(window.depart); partie.reglerVitesse(v); }, v);
    const r = await q.page.evaluate(() => new Promise((fin) => {
      const { moteur: m } = window.jeu;
      const { gl, canvas } = m;
      const lire = () => { const t = new Uint8Array(canvas.width * canvas.height * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, t); return t; };
      const vrai = m.composerAutour;
      const res = { essais: 0, points: 0, pire: 0, ou: null };
      let suite = 0;
      m.composerAutour = function (coins, etat, affichage, t) {
        vrai.call(this, coins, etat, affichage, t);
        if (++suite % 12) return;
        const a = lire();
        const { env, temps } = this.compose;
        const alors = this.temps;
        this.temps = temps;
        this.peindreGens(null);
        this.afficherEcran(env, etat, t);
        this.peindreGuides(etat, affichage, env, 0);
        this.temps = alors;
        const b = lire();
        for (let i = 0; i < a.length; i += 4) {
          const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]));
          if (d > 6) { res.points++; if (d > res.pire) [res.pire, res.ou] = [d, { x: (i / 4) % canvas.width, y: canvas.height - 1 - Math.floor(i / 4 / canvas.width) }]; }
        }
        if (++res.essais === 6) { m.composerAutour = vrai; fin(res); }
      };
      setTimeout(() => { m.composerAutour = vrai; fin(res); }, 15000);
    }));
    const ok = r.essais > 0 && r.points / r.essais < 40;
    if (!ok) fautes++;
    console.log(`${ok ? 'oui' : 'NON'} ${q.format} ${q.ville} familles ${vue} ×${v} ${q.ciel} ${q.version.nom} : ${r.essais} images comparées, ${r.points} points différents (pire écart ${r.pire}${r.ou ? ` en ${r.ou.x}, ${r.ou.y}` : ''})`);
  }
}

/** Tant que les ouvriers peignent encore ce qui vient de paraître, on ne mesurerait qu'eux. */
async function calme(page) {
  await page.waitForFunction(() => window.jeu.moteur.pret(), null, { timeout: 60000 }).catch(() => {});
  await page.evaluate(() => new Promise((fin) => {
    let depuis = 0;
    const debut = performance.now();
    const voir = () => {
      const c = window.jeu.moteur.chantier;
      const m = performance.now();
      if (c.enAttente || c.enCours.size || c.livrees) depuis = 0; else depuis ||= m;
      if ((depuis && m - depuis > 1200) || m - debut > 30000) fin(); else setTimeout(voir, 100);
    };
    voir();
  }));
}

/** Dans la page : compte les images et chronomètre les étapes du moteur. */
function relever([duree, detail]) {
  return new Promise((fin) => {
    const { moteur: m, session: s } = window.jeu;
    const c = { moteur: 0, reste: 0, entieres: 0, dessinees: 0, appels: 0, surface: 0, morceaux: 0, attitudes: 0 };
    const etapes = new Map();
    const lacher = [];
    const enveloppe = (o, f, avant, apres) => { const vrai = o[f]; if (typeof vrai !== 'function') return; const propre = Object.hasOwn(o, f); o[f] = function (...a) { const x = avant(); try { return vrai.apply(this, a); } finally { apres(x, a); } }; lacher.push(() => { if (propre) o[f] = vrai; else delete o[f]; }); };
    enveloppe(m, 'rendre', () => [performance.now(), m.dessineA], ([t, d]) => { c.moteur += performance.now() - t; if (m.dessineA !== d) { c.dessinees++; c.appels += m.appels; } });
    enveloppe(m, 'afficherEcran', () => 0, () => { if (!m.coins) c.entieres++; c.morceaux += m.coins?.length ?? 1; c.surface += m.coins ? m.coins.reduce((t, q) => t + q.l * q.h, 0) / m.canvas.width / m.canvas.height : 1; });
    enveloppe(s, 'avancer', () => performance.now(), (t) => { c.reste += performance.now() - t; });
    if (m.foule) enveloppe(m.foule, 'peindre', () => 0, () => { c.attitudes++; });
    if (detail) {
      const pixel = new Uint8Array(4);
      const { gl } = m;
      // Lire un point force la carte graphique à finir : son travail est compté dans l'étape qui l'a demandé.
      const finir = () => { const lu = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, lu); };
      const pile = [];
      for (const f of ['rendre', 'suivreGens', 'suivreRecolte', 'aRedessiner', 'monter', 'animer', 'suivreTraces', 'peindreBlocs', 'suivreOmbres', 'coinDesGens', 'peindreGens', 'peindreBloc', 'peindreOmbres', 'afficherEcran', 'preparerDevants', 'poserGens', 'poserDirects', 'afficherCarte', 'peindreLumieres', 'pleuvoir', 'peindreGuides', 'peindreEtiquettes'])
        enveloppe(m, f, () => { finir(); const q = { t: performance.now(), dedans: 0 }; pile.push(q); return q; }, (q) => {
          finir();
          const d = performance.now() - q.t;
          pile.pop();
          if (pile.length) pile[pile.length - 1].dedans += d;
          const e = etapes.get(f) ?? [0, 0];
          etapes.set(f, [e[0] + d - q.dedans, e[1] + 1]);
        });
    }
    const debut = performance.now();
    let n = 0;
    const pas = () => {
      n++;
      if (performance.now() - debut < duree) return void requestAnimationFrame(pas);
      for (const f of lacher.reverse()) f();
      const vus = m.foule?.vus ?? [];
      fin({ n, ips: n / ((performance.now() - debut) / 1000), moteur: c.moteur / n, reste: c.reste / n, attitudes: c.attitudes / n, appels: c.appels / Math.max(1, c.dessinees), morceaux: c.morceaux / Math.max(1, c.dessinees), surface: (100 * c.surface) / Math.max(1, c.dessinees), entieres: (100 * c.entieres) / Math.max(1, c.dessinees), vus: vus.length, directs: vus.filter((v) => v.direct).length, etapes: [...etapes].map(([k, [t, x]]) => [`${k}(${(x / n).toFixed(1)})`, t / n]).sort((a, b) => b[1] - a[1]).slice(0, 12) });
    };
    requestAnimationFrame(pas);
  });
}

function montrerProfil(nom, profile, n) {
  const propre = new Map();
  const par = new Map(profile.nodes.map((x) => [x.id, x]));
  profile.samples.forEach((id, i) => { const { callFrame: f } = par.get(id); const k = `${f.functionName || '(anonyme)'}:${f.lineNumber}`; propre.set(k, (propre.get(k) ?? 0) + profile.timeDeltas[i] / 1000); });
  console.log(`${nom} : ${[...propre].sort((a, b) => b[1] - a[1]).slice(0, 26).map(([k, t]) => `${k} ${(t / n).toFixed(2)}`).join(' | ')} (ms par image)`);
  // De même avec tout ce qu'elles appellent : c'est là que l'on voit quelle étape coûte. Une fonction qui s'appelle elle-même n'est comptée qu'une fois.
  const [parent, avec] = [new Map(), new Map()];
  for (const x of profile.nodes) for (const e of x.children ?? []) parent.set(e, x.id);
  const nomDe = (id) => { const { callFrame: f } = par.get(id); return `${f.functionName || '(anonyme)'}:${f.lineNumber}`; };
  profile.samples.forEach((id, i) => { const vus = new Set(); for (let q = id; q !== undefined; q = parent.get(q)) vus.add(nomDe(q)); for (const k of vus) avec.set(k, (avec.get(k) ?? 0) + profile.timeDeltas[i] / 1000); });
  console.log(`    avec leurs appels : ${[...avec].sort((a, b) => b[1] - a[1]).slice(0, 60).map(([k, t]) => `${k} ${(t / n).toFixed(2)}`).join(' | ')}`);
}

/** Les villes demandées, prêtes à coller dans le jeu : relues si rien des règles n'a changé depuis. */
async function villes() {
  const h = createHash('sha1');
  const lire = (d) => { for (const f of readdirSync(d).sort()) { const p = join(d, f); if (statSync(p).isDirectory()) lire(p); else if (p.endsWith('.ts')) h.update(readFileSync(p)); } };
  for (const d of ['src/simulation', 'src/modele', 'src/carte', 'src/donnees']) lire(d);
  for (const f of ['village', 'domaine', 'ferme', 'ciel', 'entrepots']) h.update(readFileSync(`src/jeu/banc/${f}.ts`));
  h.update(villes.toString());
  const cache = join('node_modules/.cache/fluidite', h.digest('hex').slice(0, 16));
  mkdirSync(cache, { recursive: true });
  const nombres = [...new Set(familles.map((k) => k.split('-')[0]))];
  const cles = nombres.flatMap((n) => ciels.map((c) => `${n}/${c}/${depot}`));
  const fichier = (cle) => join(cache, `${cle.replaceAll('/', '-')}.json`);
  if (existsSync(fichier('pre')) && cles.every((k) => existsSync(fichier(k)))) return { pre: JSON.parse(readFileSync(fichier('pre'), 'utf8')), textes: Object.fromEntries(cles.map((k) => [k, readFileSync(fichier(k), 'utf8')])) };
  const v = await createServer({ logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
  const [M, c, D, V, F, E, Ciel] = await Promise.all(['/src/modele/index.ts', '/src/carte/index.ts', '/src/jeu/banc/domaine.ts', '/src/jeu/banc/village.ts', '/src/jeu/banc/ferme.ts', '/src/jeu/banc/entrepots.ts', '/src/jeu/banc/ciel.ts'].map((x) => v.ssrLoadModule(x)));
  M.brancherCarte(c.generateur, c.climatPour);
  const { pre } = D.domaine();
  const res = {};
  const village = V.auDebutDe(V.unVillage(6), 'ordinaire');
  for (const n of nombres) {
    let e = V.uneVille(village, 35);
    for (let i = 0; i < 40; i++) e = F.engager(e, ['paysan', 'bucheron', 'macon', 'menuisier'][i % 4], { x: pre.x + 3 + (i % 8) * 4, y: pre.y + 11 + Math.floor(i / 8) * 3 }, `ouvrier-${i}`);
    e = F.donner(F.donner(e, 'pain', 400, { x: pre.x + 14, y: pre.y + 20.5 }), 'bois', 200, { x: pre.x + 16, y: pre.y + 20.5 });
    if (depot) {
      const siennes = [];
      for (let y = pre.y + 21; y < pre.y + 60 && siennes.length < 10; y += 3) for (let x = pre.x + 2; x < pre.x + 31 && siennes.length < 10; x += 3) {
        const avant = new Set(e.exterieurs.map((q) => q.id));
        const r = M.poserExterieur(e, { type: 'aire_depot', point: { x, y } });
        if (!r.ok) continue;
        e = r.etat;
        siennes.push(e.exterieurs.find((q) => !avant.has(q.id)).id);
      }
      e = F.batiTout(e);
      for (const id of siennes) for (const r of ['bois', 'pierre', 'planches', 'paille', 'ble', 'legumes', 'argile', 'charbon', 'briques', 'laine']) e = E.garnir(e, id, r, 40);
      console.log(`${siennes.length} aires de dépôt, ${e.simulation.stocks.filter((x) => siennes.includes(x.objetId)).length} pleines`);
    }
    // Les plus proches du pré restent : la même ville, moins peuplée.
    const l = [...D.familles(e)].sort((a, b) => Math.hypot(a.maison.x - pre.x, a.maison.y - pre.y) - Math.hypot(b.maison.x - pre.x, b.maison.y - pre.y)).slice(0, Number(n));
    const gardees = new Set(l.map((f) => f.id));
    e = { ...e, simulation: { ...e.simulation, familles: { ...e.simulation.familles, familles: D.familles(e).filter((f) => gardees.has(f.id)) } } };
    e = D.jusqua(e, (x) => x.horloge.heure >= 13.4 && x.horloge.heure < 14.5 && (Math.floor(x.horloge.jour) + 1) % 7 !== 0, 24 * 9);
    console.log(`la ville de ${n} : ${D.familles(e).reduce((s, x) => s + x.membres.length, 0)} âmes dans les familles, ${e.simulation.personnes.length - 1} ouvriers`);
    for (const ciel of ciels) {
      let q = e;
      if (ciel !== 'beau') {
        const { graine } = M.carteDe(e);
        const jour = Ciel.jourDe((x, j) => x.temps === ciel && x.debut < 13 && x.fin > 16 && x.force >= 0.5, graine);
        q = V.decaler(e, jour - Math.floor(e.horloge.jour));
        q = { ...q, simulation: { ...q.simulation, meteo: { ...q.simulation.meteo, depuis: 0 } } };
      }
      res[`${n}/${ciel}/${depot}`] = JSON.stringify({ nom: 'La ville', partie: M.serialiser(q) });
    }
  }
  await v.close();
  for (const [k, t] of Object.entries(res)) writeFileSync(fichier(k), t);
  writeFileSync(fichier('pre'), JSON.stringify(pre));
  return { pre, textes: res };
}
