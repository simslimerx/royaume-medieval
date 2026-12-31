/*
 * Service worker : garde le jeu dans le téléphone pour jouer sans réseau, et prépare les mises à jour.
 * `scripts/application.ts` remplace les trois constantes ci-dessous et écrit le résultat dans dist/sw.js.
 *
 * - Chaque version a son propre cache, rempli en entier à l'installation, ou pas du tout.
 * - Pages HTML : réseau d'abord, cache en secours (hors ligne, serveur en panne, réseau trop lent).
 * - Le reste : cache d'abord ; les fichiers d'assets/ portent leur empreinte dans leur nom, ils ne changent jamais.
 * - Un fichier gardé vide, tronqué ou illisible n'est ni donné, ni recopié dans la version suivante : on le reprend au réseau.
 * - Une nouvelle version attend la permission de la page (message « activer ») : rien ne change pendant qu'on joue.
 */
const VERSION = '__VERSION__';
const FICHIERS = ['__FICHIERS__'];
/** Taille de chaque fichier, en octets, une fois décompressé. Les pages HTML n'y sont pas. */
const TAILLES = { __TAILLES__: 0 };

const BASE = new URL('./', self.location.href);
// Le site partage son domaine avec d'autres projets : on ne touche qu'aux caches qui portent notre adresse.
const PREFIXE = `royaume ${BASE.pathname} `;
const CACHE = PREFIXE + VERSION;
/** Marque un cache qui a servi : ses fichiers peuvent encore manquer à une page restée ouverte. */
const MARQUE = new URL('./__servi', BASE).href;
const PATIENCE_MS = 4000;

const adresse = (fichier) => new URL(fichier, BASE).href;
const connus = new Set(FICHIERS);
const immuable = (fichier) => fichier.startsWith('assets/');
const nosCaches = async () => (await caches.keys()).filter((nom) => nom.startsWith(PREFIXE));

/** Ce fichier a-t-il bien tous ses octets ? D'une version précédente, on ne connaît pas la taille : il ne doit pas être vide. */
async function entier(reponse, fichier) {
  try {
    const { byteLength } = await reponse.arrayBuffer();
    return byteLength > 0 && byteLength === (TAILLES[fichier] ?? byteLength);
  } catch {
    return false;
  }
}

/** Le fichier gardé, s'il est entier. `cacheName` : `caches.open` recréerait, vide, un cache qu'on vient d'effacer. */
async function chercher(fichier) {
  for (const nom of [CACHE, ...(await nosCaches()).filter((n) => n !== CACHE).reverse()]) {
    const lire = () => caches.match(adresse(fichier), { cacheName: nom });
    const trouve = await lire();
    // On vérifie une lecture et on en donne une autre, telle quelle : le navigateur garde ainsi le script déjà préparé.
    if (trouve && (await entier(trouve, fichier))) return lire();
  }
  return undefined;
}

async function telecharger(fichier, cache) {
  const reponse = await fetch(adresse(fichier), { cache });
  if (!reponse.ok) throw new Error(`${fichier} : ${reponse.status}`);
  return reponse;
}

async function ranger(cache, fichier) {
  // Un fichier déjà reçu avec une version précédente n'est pas téléchargé de nouveau.
  let reponse = immuable(fichier) ? await chercher(fichier) : undefined;
  if (!reponse) {
    reponse = await telecharger(fichier, immuable(fichier) ? 'default' : 'no-cache');
    // Abîmé dans la réserve du navigateur : une seconde fois, au réseau.
    if (!(await entier(reponse.clone(), fichier))) reponse = await telecharger(fichier, 'reload');
    if (!(await entier(reponse.clone(), fichier))) throw new Error(`${fichier} : incomplet`);
  }
  // Pendant une mise en ligne, le serveur peut encore donner l'ancienne page : on réessaiera plus tard.
  if (fichier.endsWith('.html') && !(await reponse.clone().text()).includes(VERSION)) throw new Error(`${fichier} : autre version`);
  await cache.put(adresse(fichier), reponse);
}

async function installer() {
  const cache = await caches.open(CACHE);
  const resultats = await Promise.allSettled(FICHIERS.map((f) => ranger(cache, f)));
  const echec = resultats.find((r) => r.status === 'rejected');
  if (!echec) return;
  await caches.delete(CACHE);
  throw echec.reason;
}

async function activer() {
  let precedent = '';
  const autres = (await nosCaches()).filter((nom) => nom !== CACHE);
  for (const nom of autres) if (await (await caches.open(nom)).match(MARQUE)) precedent = nom;
  await Promise.all(autres.filter((nom) => nom !== precedent).map((nom) => caches.delete(nom)));
  await (await caches.open(CACHE)).put(MARQUE, new Response(''));
  await self.clients.claim();
}

self.addEventListener('install', (e) => e.waitUntil(installer()));
self.addEventListener('activate', (e) => e.waitUntil(activer()));
self.addEventListener('message', (e) => {
  if (e.data === 'version') e.ports[0]?.postMessage(VERSION);
  if (e.data === 'activer') e.waitUntil(self.skipWaiting());
});

/** Nom du fichier demandé dans le site, ou null s'il ne nous regarde pas. */
function fichierDe(requete) {
  const url = new URL(requete.url);
  if (requete.method !== 'GET' || url.origin !== BASE.origin || !url.pathname.startsWith(BASE.pathname)) return null;
  const nom = decodeURIComponent(url.pathname.slice(BASE.pathname.length)) || 'index.html';
  if (connus.has(nom)) return nom;
  if (connus.has(`${nom}.html`)) return `${nom}.html`;
  // Fichier d'une version précédente, demandé par une page restée ouverte.
  return immuable(nom) ? nom : null;
}

async function donnerPage(requete, fichier) {
  const garde = await chercher(fichier);
  const reseau = fetch(requete, { cache: 'no-cache' });
  if (!garde) return reseau;
  const secours = new Promise((ok) => setTimeout(ok, PATIENCE_MS, garde));
  return Promise.race([reseau.then((r) => (r.status >= 400 ? garde : r), () => garde), secours]);
}

async function donner(e, fichier) {
  const garde = await chercher(fichier);
  if (garde) return garde;
  // Absent, ou abîmé : on le reprend au réseau, et on le garde pour la prochaine fois.
  const reponse = await fetch(adresse(fichier), { cache: connus.has(fichier) ? 'reload' : 'default' });
  if (connus.has(fichier) && reponse.ok) {
    const copie = reponse.clone();
    e.waitUntil((async () => {
      if ((await caches.has(CACHE)) && (await entier(copie.clone(), fichier))) await (await caches.open(CACHE)).put(adresse(fichier), copie);
    })().catch(() => {}));
  }
  return reponse;
}

self.addEventListener('fetch', (e) => {
  const fichier = fichierDe(e.request);
  if (!fichier) return;
  if (fichier.endsWith('.html')) return e.respondWith(donnerPage(e.request, fichier));
  // La page n'a pas démarré et reprend ses fichiers (voir jeu.html) : ce qui est gardé ne compte plus.
  if (e.request.cache === 'reload') return;
  e.respondWith(donner(e, fichier));
});
