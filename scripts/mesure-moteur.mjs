/**
 * Mesure la vitesse du moteur sur le banc d'essai, en émulation de téléphone (390 × 844, densité 3, tactile).
 *   npm run mesure                      processeur normal puis ralenti 4 fois, jour et nuit
 *   npm run mesure -- --duree=5 --cpu=4 --modes=camera,maison
 *   npm run mesure -- --tours=5 --scene=fete   (médiane et étendue sur cinq tours ; scène aux trente lampadaires)
 * Modes : camera (déplacement + zoom + heure), glisser, zoom, heure, maison (un mur tiré à chaque image), tout.
 *
 * À savoir : le navigateur d'essai n'a pas de vraie carte graphique, un logiciel l'imite avec le processeur.
 * La ligne « témoin » donne donc le plafond de la machine : une page qui ne fait que recopier une image.
 */
import { createRequire } from 'node:module';
import { createServer } from 'vite';

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = require('/opt/node-tools/node_modules/playwright'));
}

const options = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const duree = Number(options.duree ?? 10) * 1000;
const cpus = (options.cpu ?? '1,4').split(',').map(Number);
const tours = Number(options.tours ?? 1);
const moments = [['jour', 13], ['nuit', 22.5]].filter(([nom]) => (options.moments ?? 'jour,nuit').split(',').includes(nom));
const modes = (options.modes ?? 'camera,maison').split(',');
/** Temps laissé au réglage automatique de la finesse avant de compter. */
const MISE_EN_ROUTE = 2000;

const serveur = await createServer({ logLevel: 'error', server: { port: 5200 + (process.pid % 700), hmr: false, watch: null } });
await serveur.listen();
const adresse = serveur.resolvedUrls.local[0];
const navigateur = await chromium.launch();
const telephone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true };
const lignes = [];
let erreurs = 0;

const resumer = (ecarts) => {
  const r = [...ecarts].sort((a, b) => a - b);
  return { moyenne: (1000 * r.length) / r.reduce((a, b) => a + b, 0), pire: 1000 / r[Math.min(r.length - 1, Math.floor(r.length * 0.99))] };
};
async function ouvrir(cpu) {
  const contexte = await navigateur.newContext(telephone);
  const page = await contexte.newPage();
  page.on('pageerror', (e) => {
    erreurs++;
    console.error(e.stack);
  });
  const cdp = await contexte.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  return { contexte, page };
}

/** Une image plein écran recopiée à chaque image, sans rien d'autre : aucun moteur ne peut faire mieux ici. */
async function temoin(cpu, densite) {
  const { contexte, page } = await ouvrir(cpu);
  await page.setContent('<body style="margin:0"><canvas style="width:390px;height:844px;display:block"></canvas>');
  const ecarts = await page.evaluate(async (d) => {
    const c = document.querySelector('canvas');
    c.width = 390 * d;
    c.height = 844 * d;
    const gl = c.getContext('webgl2', { alpha: false, antialias: false });
    const p = gl.createProgram();
    for (const [t, s] of [
      [gl.VERTEX_SHADER, 'uniform float z;out vec2 v;void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.;gl_Position=vec4(q*2.-1.,0,1);v=q*.9+z;}'],
      [gl.FRAGMENT_SHADER, 'precision highp float;uniform sampler2D a;in vec2 v;out vec4 o;void main(){o=texture(a,v);}'],
    ]) {
      const x = gl.createShader(t);
      gl.shaderSource(x, `#version 300 es\n${s}`);
      gl.compileShader(x);
      gl.attachShader(p, x);
    }
    gl.linkProgram(p);
    gl.useProgram(p);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, c.width, c.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const z = gl.getUniformLocation(p, 'z');
    const l = [];
    await new Promise((fin) => {
      let avant = 0;
      const debut = performance.now();
      const f = (t) => {
        if (avant) l.push(t - avant);
        avant = t;
        gl.uniform1f(z, Math.sin(t / 300) * 0.05);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        if (performance.now() - debut > 3000) fin();
        else requestAnimationFrame(f);
      };
      requestAnimationFrame(f);
    });
    return l;
  }, densite);
  await contexte.close();
  return resumer(ecarts);
}

/** « médiane (min à max) » quand il y a plusieurs tours. */
const dire = (valeurs, chiffres = 0) => {
  const v = [...valeurs].sort((a, b) => a - b);
  const milieu = v[Math.floor((v.length - 1) / 2)];
  return v.length < 2 ? milieu.toFixed(chiffres) : `${milieu.toFixed(chiffres)} (${v[0].toFixed(chiffres)} à ${v[v.length - 1].toFixed(chiffres)})`;
};
const resultats = new Map();
const noter = (cle, valeurs) => {
  const r = resultats.get(cle) ?? {};
  for (const [k, v] of Object.entries(valeurs)) (r[k] ??= []).push(v);
  resultats.set(cle, r);
};

try {
  // Les cas alternent à chaque tour : une gêne passagère de la machine ne tombe pas toujours sur le même.
  for (let tour = 0; tour < tours; tour++) {
    for (const cpu of cpus) {
      const nomCpu = cpu > 1 ? `÷ ${cpu}` : 'normal';
      for (const d of tour ? [] : [2, 1]) {
        const r = await temoin(cpu, d);
        noter(`témoin, densité ${d}|${nomCpu}`, { moyenne: r.moyenne, pire: r.pire });
      }
      for (const mode of modes) {
        for (const [nom, heure] of moments) {
          const { contexte, page } = await ouvrir(cpu);
          await page.goto(`${adresse}banc.html?nu=1&toits=1&heure=${heure}&scene=${options.scene ?? ''}&etiquettes=${options.etiquettes ?? 'auto'}`);
          await page.waitForSelector('body[data-pret]', { timeout: 90000 });
          const demarrage = await page.evaluate(() => window.banc.demarrage());
          await page.evaluate((m) => window.banc.torturer(m), mode);
          await page.waitForTimeout(MISE_EN_ROUTE);
          await page.evaluate(() => window.banc.releverDebut());
          await page.waitForTimeout(duree);
          const r = resumer(await page.evaluate(() => window.banc.releverFin()));
          const d = await page.evaluate(() => window.banc.diagnostic());
          erreurs += d.erreurs.length;
          noter(`${mode}, ${nom}|${nomCpu}`, { moyenne: r.moyenne, pire: r.pire, calcul: d.msMoyen, densite: d.densite, retard: mode === 'maison' || mode === 'tout' ? d.retardGesteMs : NaN, memoire: d.memoireMo, premiere: demarrage.premiere, complete: demarrage.complete });
          await contexte.close();
        }
      }
    }
  }
  for (const [cle, r] of resultats) {
    const [cas, processeur] = cle.split('|');
    lignes.push({
      cas, processeur, 'images/s': dire(r.moyenne), 'pire 1 %': dire(r.pire),
      ...(r.calcul ? { 'calcul ms': dire(r.calcul, 1), densité: dire(r.densite, 2), 'retard geste ms': Number.isNaN(r.retard[0]) ? '' : dire(r.retard), Mo: dire(r.memoire), '1re image ms': dire(r.premiere), 'tout net ms': dire(r.complete) } : {}),
    });
  }
  console.table(lignes);
} finally {
  await navigateur.close();
  await serveur.close();
}
process.exit(erreurs ? 1 : 0);
