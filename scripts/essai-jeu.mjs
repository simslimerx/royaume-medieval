/**
 * Joue une vraie partie dans la page construite, avec de vrais doigts (CDP), en portrait puis en paysage.
 *   npm run essai                       captures dans $ESSAI_SORTIE ou captures/jeu
 *   npm run essai -- --sortie=dossier --vue=portrait --mesure
 *   npm run essai -- --vue=troupeaux --ecran=paysage      une vue, sur un seul écran
 *   ESSAI_MESURES=1 npm run essai -- --vue=ouvertures     dit aussi combien chaque porte et fenêtre à venir se détache
 *   npm run essai -- --vue=murs --dist=dossier            sans reconstruire : le jeu déjà bâti dans ce dossier
 *   npm run essai -- --vue=equipement --ecran=portrait --taille=320      et une seule de ses tailles
 * Échoue si l'état obtenu n'est pas le bon, si un bouton est caché, ou à la moindre erreur console.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build, createServer, preview } from 'vite';
import { chargerPlaywright } from './capture-pages.mjs';

const options = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const sortie = resolve(options.sortie ?? process.env.ESSAI_SORTIE ?? 'captures/jeu');
mkdirSync(sortie, { recursive: true });
const VUES = { portrait: { width: 390, height: 844 }, paysage: { width: 844, height: 390 }, petit: { width: 320, height: 640 } };

const dossier = options.dist ? resolve(options.dist) : mkdtempSync(join(tmpdir(), 'essai-jeu-'));
if (!options.dist) await build({ logLevel: 'error', build: { outDir: dossier, emptyOutDir: true } });
const serveur = await preview({ logLevel: 'error', build: { outDir: dossier }, preview: { port: 7300 + (process.pid % 300) } });
const adresse = `${serveur.resolvedUrls.local[0]}jeu.html`;
const navigateur = await chargerPlaywright().chromium.launch();
const erreurs = [];
let derniere = null;
const remarques = new Set();
const verifier = (vrai, quoi) => {
  if (!vrai) throw new Error(`Attendu : ${quoi}`);
};

/** Tout le terrain tient dans la zone libre, avec une marge d'un demi-mètre. */
const terrainEntier = (lire) => lire(() => {
  const { camera: c, partie } = window.jeu.session;
  const { largeur, hauteur } = partie.etat.terrain;
  const [z, a, b] = [c.zone, c.versEcran({ x: 0, y: 0 }), c.versEcran({ x: largeur, y: hauteur })];
  const jeux = [a.x - z.x0, a.y - z.y0, z.x1 - b.x, z.y1 - b.y];
  const marge = Math.min(...jeux) / c.vue.echelle;
  return marge > 0.35 && marge < 0.65;
});

/** Passe l'écran de départ. */
async function entrer(page, quoi = 'Atelier') {
  await page.waitForSelector('.accueil[data-lu="oui"]', { timeout: 60000 });
  await page.locator(quoi === 'Reprendre' ? '.pays-garde .entree' : '.entree').filter({ has: page.locator('b', { hasText: quoi }) }).first().click();
  if (quoi !== 'Nouveau pays' && quoi !== 'Reprendre une partie copiée') await page.waitForFunction(() => window.jeu?.moteur, null, { timeout: 60000 });
}

/** Le bouton du temps dit « Pause », et rien ne le couvre. */
const pauseEnHaut = (lire) => lire(() => {
  const b = document.querySelector('.haut .heure + .bi');
  const c = b.getBoundingClientRect();
  return /^En pause/.test(b.getAttribute('aria-label')) && [0.2, 0.5, 0.8].every((k) => b.contains(document.elementFromPoint(c.x + c.width * k, c.y + c.height / 2)));
});

/** Le petit menu n'a pas de croix : toucher à côté, Échap, le retour du téléphone et le lecteur d'écran le ferment, sans changer de mode. */
async function fermetures(t, page, ouvrir) {
  const ferme = async (quoi) => { await t.attendre(300); verifier(await t.lire(() => !window.jeu.session.roulette.ouverte && window.jeu.session.outil === 'agir' && !window.jeu.session.tiroir), `${quoi} ferme le petit menu, et rien d’autre`); };
  await ouvrir();
  const dit = await t.lire(() => { const m = document.querySelector('.roulette'); return { croix: !!m.querySelector('.titre-cran[aria-label="Fermer"]'), nom: m.getAttribute('aria-label'), liste: m.querySelector('[role="menu"]').getAttribute('aria-label'), titre: window.jeu.session.roulette.titre }; });
  verifier(!dit.croix && dit.nom === dit.titre && dit.liste === dit.titre && !!dit.titre, `pas de croix, et le menu a un nom à la voix (${JSON.stringify(dit)})`);
  await t.aCote();
  await ouvrir();
  await page.keyboard.press('Escape');
  await ferme('Échap');
  await ouvrir();
  await page.evaluate(() => history.back());
  await ferme('le retour du téléphone');
  await ouvrir();
  await page.getByRole('button', { name: 'Fermer', exact: true }).and(page.locator('.roulette button')).evaluate((b) => b.click());
  await ferme('le bouton du lecteur d’écran');
}

/** Crée le pays, puis referme le récit de l'arrivée ; `lire` : le laisser ouvert. */
async function creerPays(page, lire = false) {
  await page.locator('.creer').click();
  await page.waitForFunction(() => window.jeu?.moteur, null, { timeout: 90000 });
  if (lire) return;
  const b = page.locator('.parchemin .principal');
  await b.waitFor({ timeout: 20000 });
  await b.click();
  await page.locator('.parchemin').waitFor({ state: 'detached', timeout: 5000 });
}
/** Construire, comme un joueur : `o.lire` lit la page, `o.toucher` touche un point de l'écran (px), `o.attendre` laisse passer un temps. */
function mainDe(o) {
  const { lire, attendre } = o;
  const ou = () => lire(() => {
    const { session: s } = window.jeu;
    const visible = (x) => !!document.querySelector(x)?.offsetParent;
    return { visite: s.visite, tiroir: s.tiroir, section: s.construire.section, liste: s.construire.liste ? (s.construire.liste.change ? 'change' : 'case') : null, infos: s.construire.infos !== null, place: !!s.placement?.ou, etage: document.querySelector('.outils').dataset.etage, barre: [...document.querySelectorAll('.outils .rangee')].some((e) => e.offsetParent), menu: visible('.modif-k'), trace: !!s.familles.trace };
  });
  /** Un bouton que l'on voit, posé, que rien ne couvre et assez grand pour le doigt ; `texte` : ce qu'il porte. */
  const clic = async (sel, texte) => {
    const trouver = () => lire(([x, y]) => {
      const nom = (e) => (e.querySelector('b, span:last-child') ?? e).textContent.replace(/[\u00a0\u202f]/g, ' ').trim();
      const b = [...document.querySelectorAll(x)].find((e) => e.offsetParent && !e.disabled && (!y || nom(e) === y));
      if (!b) return null;
      b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const c = b.getBoundingClientRect();
      const q = { x: c.x + c.width / 2, y: c.y + c.height / 2 };
      const e = document.elementFromPoint(q.x, q.y);
      // Une machine chargée fige un tiroir au milieu de son glissement : immobile n'est pas posé.
      let glisse = false;
      for (let x = b; x && !glisse; x = x.parentElement) glisse = x.getAnimations().some((k) => k.playState === 'running' && k.effect.getTiming().iterations !== Infinity);
      return { ...q, l: c.width, h: c.height, dessus: b.contains(e), par: e?.className, glisse };
    }, [sel, texte]);
    let p = await trouver();
    // Le tiroir peut encore glisser, la barre changer : on attend que le bouton soit posé.
    for (let k = 0; k < 25; k++) { await new Promise((f) => setTimeout(f, 70)); const q = await trouver(); if (p?.dessus && q && !q.glisse && q.x === p.x && q.y === p.y) break; p = q; }
    verifier(p && p.dessus && p.l >= 43.5 && p.h >= 43.5, `« ${texte ?? sel} » se touche (${JSON.stringify(p)}, ${JSON.stringify(await ou())})`);
    await o.toucher(p);
    await attendre(140);
  };
  /** Ce qui est en cours est gardé par le bouton rouge ; rien de fait, on y renonce. « Terminer » rend la liste : on la referme sur les cases. */
  const finir = async () => {
    const e = await ou();
    if (e.liste === 'case') return clic('.retour-k');
    if (e.etage !== 'actions') return;
    const b = await lire(() => { const x = document.querySelector('.outils .terminer'); return !!x && !x.disabled; });
    await clic(b ? '.outils .terminer' : '.outils .revenir');
    if ((await ou()).liste === 'case') await clic('.retour-k');
  };
  /** Rien n'est bâti : ce qui se montre s'en va, et sa liste se referme. */
  const renoncer = async () => { await clic('.outils .revenir'); if ((await ou()).liste === 'case') await clic('.retour-k'); };
  /** Le retour du téléphone : un cran. */
  const reculer = async () => { await lire(() => window.jeu.session.revenir()); await attendre(260); };
  /** Le tiroir de Construire, sur les cases. */
  const ouvrir = async () => {
    for (let k = 0; k < 8; k++) {
      const e = await ou();
      if (e.etage === 'actions') await finir();
      else if (e.tiroir === 'construire' && !e.liste) return;
      else if (e.tiroir === 'construire') await clic('.retour-k');
      else if (e.menu) await lire(() => document.querySelector('.modif-k .fermer-voix').click());
      else if (e.tiroir) await reculer();
      else await clic('.outils button[data-commande="construire"]');
    }
    verifier((await ou()).tiroir === 'construire', `le tiroir de Construire s’ouvre (${JSON.stringify(await ou())})`);
  };
  const section = async (id) => {
    await ouvrir();
    if ((await ou()).section !== id) await clic(`.sections-k [data-section="${id}"]`);
    verifier((await ou()).section === id, `la section « ${id} » s’ouvre`);
  };
  /** La liste d'une case, par son nom ou sa clé. */
  const laCase = async (id, nom) => { await section(id); await (/^[a-z]+-|^[a-z_]+$/.test(nom) ? clic(`.case-k[data-cle="${nom}"]`) : clic('.case-k', nom)); verifier((await ou()).liste === 'case', `« ${nom} » ouvre sa liste`); };
  /** Prend ce modèle : sa ligne, puis le bouton rouge. Si sa liste est déjà ouverte, on n'en sort pas. */
  const modele = async (nom) => {
    const la = () => lire((x) => [...document.querySelectorAll('.ligne-k > b')].some((b) => b.offsetParent && b.textContent.replace(/[\u00a0\u202f]/g, ' ') === x), nom);
    if (!(await la())) await laCase(...RANGES[nom]);
    await clic('.ligne-k', nom);
    await clic('.fort-k');
  };
  /** Mur ou Sol : la liste, avec la matière du moment. Quelque chose est choisi ? C'est sa matière que l'on change. */
  const matiere = async (nom) => {
    const e = await ou();
    if (e.menu && await lire((x) => [...document.querySelectorAll('.case-m b')].some((b) => b.textContent === x), nom)) return clic('.case-m', nom);
    await laCase('maison', nom);
  };
  /** Avant de toucher la carte : ce qui est choisi dans la liste se prend, et ce que le tiroir ou un menu couvre se découvre. */
  const avantCarte = async (p) => {
    const e = await ou();
    if (e.visite) return p;
    const w = await lire((q) => window.jeu.session.camera.versMonde(q), p);
    if (e.liste === 'case' && !e.infos) await clic('.fort-k');
    if ((await ou()).menu && await lire((q) => !!document.elementFromPoint(q.x, q.y)?.closest('.modif-k'), p)) await lire(() => document.querySelector('.modif-k .fermer-voix').click());
    const libre = await lire((q) => { const { camera: c } = window.jeu.session; const { x, y } = c.versEcran(q); const z = c.zone; return x > z.x0 + 6 && x < z.x1 - 6 && y > z.y0 + 6 && y < z.y1 - 6 && document.elementFromPoint(x, y)?.tagName === 'CANVAS'; }, w);
    // On glisse la carte pour voir l'endroit, comme on le ferait du doigt.
    if (!libre) { await lire((q) => { const { camera: c } = window.jeu.session; const a = c.versEcran(q); const z = c.zone; c.deplacer((z.x0 + z.x1) / 2 - a.x, (z.y0 + z.y1) / 2 - a.y); }, w); await attendre(120); }
    return lire((q) => window.jeu.session.camera.versEcran(q), w);
  };
  /** La chose se montre là où l'on a touché : « Bâtir ». */
  const apresCarte = async () => {
    if (!(await ou()).place) return;
    if (await lire(() => !document.querySelector('.outils .terminer')?.disabled)) await clic('.outils .terminer');
  };
  /** Une case du petit menu. */
  const agir = (nom) => clic('.case-m', nom);
  /** Jusqu'à la barre de tous les jours, sans rien d'ouvert. */
  const barre = async () => {
    for (let k = 0; k < 8; k++) {
      const e = await ou();
      if (e.etage === 'principale' && e.barre && (!e.tiroir || e.tiroir !== 'construire')) return;
      if (e.etage === 'actions') await finir(); else await reculer();
    }
  };
  return { ou, clic, finir, renoncer, reculer, ouvrir, section, laCase, modele, matiere, avantCarte, apresCarte, agir, barre };
}
const PRINCIPAUX = ['Regarder', 'Agir', 'Construire', 'Royaume', 'Menu'];

/** À la souris : chaque case du petit menu, ou chaque bouton de la barre, se voit et se clique en entier. */
async function toutSeVoit(lire) {
  await new Promise((f) => setTimeout(f, 250));
  const r = await lire(() => {
    const menu = document.querySelector('.modif-k');
    const l = [...document.querySelectorAll(menu?.offsetParent ? '.case-m' : '.outils .rangee button')];
    const rates = l.filter((b) => {
      const c = b.getBoundingClientRect();
      const nom = b.querySelector('b, span').getBoundingClientRect();
      return c.left < 0 || c.top < 0 || c.right > innerWidth + 0.5 || c.bottom > innerHeight + 0.5 || c.width < 43.5 || c.height < 43.5 || nom.left < c.left - 0.5 || nom.right > c.right + 0.5 || nom.bottom > c.bottom + 0.5 || (!b.disabled && !b.contains(document.elementFromPoint(c.x + c.width / 2, c.y + c.height / 2)));
    });
    return { noms: l.map((b) => b.textContent.trim()), rates: rates.map((b) => b.textContent.trim()) };
  });
  verifier(r.noms.length > 1, `des boutons à l’écran (${r.noms})`);
  verifier(!r.rates.length, `chaque action se voit en entier (${r.rates})`);
  return r.noms;
}

async function ouvrir(vue, cpu = 1) {
  const contexte = await navigateur.newContext({ viewport: VUES[vue], deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR' });
  const page = await contexte.newPage();
  derniere = page;
  page.on('console', (m) => m.type() === 'error' && erreurs.push(`${vue} : ${m.text()}`));
  page.on('pageerror', (e) => erreurs.push(`${vue} : ${e.stack}`));
  const cdp = await contexte.newCDPSession(page);
  if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  await page.goto(adresse);
  await entrer(page);
  const t = telephone(page, cdp);
  await t.net();
  return { contexte, page, t };
}

/** Où se trouve chaque modèle des essais : sa section, puis sa case. */
const RANGES = {
  'Lit en bois': ['dormir', 'lit'], 'Lit de planches': ['dormir', 'lit'], Paillasse: ['dormir', 'lit'], 'Table en bois': ['manger', 'table'], Chaise: ['manger', 'chaise'], Tabouret: ['manger', 'chaise'], 'Âtre en pierre': ['cuisiner', 'foyer'], Foyer: ['cuisiner', 'foyer'],
  Pommier: ['arbres', 'd-pommier'], Chêne: ['arbres', 'd-chene'], Puits: ['champs', 'd-puits'], Épouvantail: ['champs', 'd-epouvantail'], Lampadaire: ['village', 'd-eclairage'], Babillard: ['village', 'd-babillard'], 'Étal de marché': ['village', 'd-etal'],
  'Grande serre': ['champs', 'd-serre'], 'Ruche de paille': ['betes', 'd-ruche'], 'Grenier sur pilotis': ['ranger', 'd-reserves'], 'Meule de foin': ['ranger', 'd-reserves'],
  Bûcher: ['ranger', 'd-reserves'], 'Clôture de piquets': ['clotures', 'd-cloture'], Poulailler: ['betes', 'd-basse-cour'], Mangeoire: ['betes', 'd-basse-cour'], 'Cuve de tanneur': ['ateliers', 'd-cuve_tanneur'], Rouet: ['etablis', 'rouet'], 'Égouttoir à fromage': ['etablis', 'egouttoir'], 'Moule à chandelles': ['etablis', 'moule_chandelles'], Panneau: ['village', 'd-pancartes'], 'Hutte de branches': ['maison', 'd-hutte_branches'],
  Bougie: ['decorer', 'eclairer'], 'Peau de bête': ['decorer', 'tapis'], 'Trophée de chasse': ['decorer', 'murs'], 'Harpe de cour': ['decorer', 'musique'], Chat: ['betes', 'animaux'],
};
/** Les matières et les modèles de la maison, dans la section Maison. */
for (const [nom, l] of Object.entries({
  Sol: ['Terre battue', 'Gravier', 'Pavés de pierre', 'Plancher de bois', 'Parquet ciré', 'Parquet marqueté', 'Dalles de pierre', 'Damier de pierre', 'Marbre de couleurs'],
  Mur: ['Torchis', 'Colombages et torchis', 'Murs de bois', 'Murs de pierre', 'Pierre de taille', 'Murs de marbre'], Toit: ['Chaume', 'Tuiles rouges', 'Lauzes', 'Ardoise'],
  Portillon: ['Portillon de lattes', 'Grille de fer forgé'], Porte: ['Porte de planches', 'Porte de chêne'], Fenêtre: ['Fenêtre à croisillons', 'Baie à volet de bois'],
})) for (const x of l) RANGES[x] = ['maison', nom];
/** Des doigts sur l'écran. Positions en pixels, ou en mètres du terrain avec `m(x, y)`. */
function telephone(page, cdp) {
  const envoyer = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p, id) => ({ x: p.x, y: p.y, id })) });
  /** Attend ce temps, puis que l'écran ait vraiment suivi : trois images de plus, et plus aucune barre en mouvement. */
  const attendre = async (ms) => {
    await page.waitForTimeout(ms);
    await page.evaluate(async () => {
      for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(r));
      const fin = performance.now() + 1500;
      while (performance.now() < fin && document.getAnimations().some((x) => x.playState === 'running' && x.effect?.target?.closest?.('.tiroir, .outils'))) await new Promise((r) => requestAnimationFrame(r));
    }).catch(() => {});
  };
  const m = (x, y) => page.evaluate(([a, b]) => window.jeu.session.camera.versEcran({ x: a, y: b }), [x, y]);
  const lire = (f, arg) => page.evaluate(f, arg);
  const t = {
    m, lire, attendre,
    etat: () => lire(() => window.jeu.session.partie.etat),
    net: async (ou = 'départ') => {
      const pret = await page.waitForFunction(() => window.jeu.moteur.pret(), null, { timeout: 30000 }).catch(() => null);
      // La partie se joue quand même : on le signale sans arrêter l'essai. Une partie recollée se peint en 8 à 10 s sur cette machine, avant comme après l'élevage : 12 s ne suffisaient pas toujours.
      if (!pret) remarques.add(`Le moteur ne se dit jamais prêt (${ou}, échelle ${await lire(() => window.jeu.session.camera.vue.echelle.toFixed(1))}) : ${JSON.stringify(await lire(() => { const { manque, remuant, aFinir, chantier } = window.jeu.moteur; return { manque, remuant, aFinir, attente: chantier?.enAttente, arrivees: chantier?.arrivees.length }; }))}`);
      await attendre(150);
    },
    /** Touche la carte. Dans Construire : ce qui est choisi dans la liste se prend d'abord ; et ce qui se montre alors se bâtit. */
    async toucher(p) {
      await t.poser(await t.main.avantCarte(p));
      await t.main.apresCarte();
    },
    /** Un doigt, à cet endroit de l'écran, sans rien de plus. */
    async poser(p) {
      await envoyer('touchStart', [p]);
      await page.waitForTimeout(30);
      await envoyer('touchEnd', []);
      await attendre(360);
    },
    /** Le doigt reste posé, puis se lève ; à la souris, un clic droit. */
    async tenir(p) {
      if (t.souris) { await page.mouse.click(p.x, p.y, { button: 'right' }); return attendre(300); }
      await envoyer('touchStart', [p]);
      await attendre(700);
      await envoyer('touchEnd', []);
      await attendre(300);
    },
    /** Agir : la barre roulante de ce qui est là. Au doigt, un appui long ; à la souris, un clic droit. */
    async derouler(p) {
      // Une annonce ou une carte peut passer un instant sur ce point : on attend que le doigt touche la carte. Elle reste ? On appuie quand même, et l'essai dira ce qui couvre.
      const dessus = (q) => { const e = document.elementFromPoint(q.x, q.y); return !e || e.tagName === 'CANVAS' ? null : `${e.tagName.toLowerCase()}.${e.className} « ${(e.textContent ?? '').slice(0, 40)} »`; };
      await page.waitForFunction(`!(${dessus})(${JSON.stringify(p)})`, null, { timeout: 8000 }).catch(() => {});
      const couvre = await lire(dessus, p);
      const z0 = await lire(() => window.jeu.session.camera.zone);
      if (t.souris) { await page.mouse.move(p.x, p.y, { steps: 3 }); await page.mouse.click(p.x, p.y, { button: 'right' }); await attendre(300); } else { await envoyer('touchStart', [p]); await attendre(700); await t.ouvert(); await envoyer('touchEnd', []); await attendre(360); }
      // Sur une machine chargée, l'image suivante peut tarder.
      await page.locator('.roulette').waitFor({ timeout: 4000 }).catch(() => {});
      verifier(await page.locator('.roulette').isVisible(), `la barre roulante paraît (${couvre ? `couvert par ${couvre}` : 'rien ne couvre'} ; ${JSON.stringify(await lire(() => { const { session: s } = window.jeu; return { outil: s.outil, tiroir: s.tiroir, etage: s.etages?.n, ouverte: s.roulette.ouverte, message: s.message?.texte }; }))})`);
      const b = await page.locator('.roulette').boundingBox();
      const { width, height } = page.viewportSize();
      verifier(b.x >= 0 && b.y >= 0 && b.x + b.width <= width && b.y + b.height <= height, `elle tient dans l’écran (${JSON.stringify(b)})`);
      // Trop haute pour tenir au-dessus ou au-dessous, trop large pour tenir à côté : elle couvre le point touché, et lever le doigt n'a rien lancé.
      // « Annuler » s'efface tout seul après un moment : la place compte seulement si elle était déjà là quand le menu s'est ouvert.
      const z1 = await lire(() => window.jeu.session.camera.zone);
      const z = { x0: Math.max(z0.x0, z1.x0), y0: Math.max(z0.y0, z1.y0), x1: Math.min(z0.x1, z1.x1), y1: Math.min(z0.y1, z1.y1) };
      const place = Math.max(p.x - z.x0, z.x1 - p.x) >= b.width + 20 || Math.max(p.y - z.y0, z.y1 - p.y) >= b.height + 44;
      verifier(!place || !(p.x > b.x && p.x < b.x + b.width && p.y > b.y && p.y < b.y + b.height), `elle n’est pas sous le doigt (${JSON.stringify([p, b, z0, z1])})`);
    },
    /** Sur une machine chargée, le menu peut tarder : le doigt reste posé tant qu'il n'est pas là. */
    ouvert: () => page.waitForFunction(() => window.jeu.session.roulette.ouverte, null, { timeout: 5000 }).catch(() => {}),
    /** Tout ce que dit la barre roulante. */
    async crans() { return lire(() => { const { roulette: r } = window.jeu.session; return r.ouverte ? [r.titre, ...r.dits, ...r.tous.map((c) => `${c.nom} : ${c.detail}`)].join(' | ').replace(/\s+/g, ' ') : ''; }); },
    /** Amène cette action au milieu, puis la touche. */
    async cran(nom, encore) {
      // Un lieu sans pancarte n'a pas d'en-tête, donc pas de croix : on ferme comme la voix.
      if (nom === 'Fermer' && await lire(() => { const b = document.querySelector('.roulette .fermer-voix'); if (!b || b.hidden) return false; b.click(); return true; })) { await attendre(300); return verifier(!(await page.locator('.roulette').isVisible()), 'le menu se ferme'); }
      const la = await lire((x) => { const { roulette: r } = window.jeu.session; const c = r.tous.find((k) => k.nom.startsWith(x)); if (c) r.viserId(c.id); return !!c; }, nom);
      verifier(la, `une action « ${nom} » (${await t.crans()})`);
      await attendre(260);
      // Le menu peut changer de place quand une ligne s'ajoute : on ne le touche qu'une fois posé.
      let b = await page.locator('.cran.vise').boundingBox();
      for (let k = 0; k < 8; k++) { await page.waitForTimeout(60); const c = await page.locator('.cran.vise').boundingBox().catch(() => null); if (b && c && c.y === b.y && c.x === b.x) break; b = c; }
      verifier(b.height >= 36 && b.width >= 38, `l’action se touche facilement (${JSON.stringify(b)})`);
      await t.poser({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
      // Une ligne a pu s'ajouter au même instant : le menu n'a alors rien fait, on recommence.
      if (await page.locator('.roulette').isVisible() && !encore) return t.cran(nom, true);
      verifier(!(await page.locator('.roulette').isVisible()), 'la barre se referme');
    },
    /** Ferme le petit menu comme un joueur : il touche la carte, à côté. */
    async aCote() {
      const q = await lire(() => {
        const b = document.querySelector('.roulette').getBoundingClientRect();
        for (let y = 60; y < innerHeight; y += 12) for (let x = 12; x < innerWidth; x += 12) if ((x < b.left - 12 || x > b.right + 12 || y < b.top - 12 || y > b.bottom + 12) && document.elementFromPoint(x, y)?.tagName === 'CANVAS') return { x, y };
        return null;
      });
      verifier(q, 'il reste de la carte à toucher à côté du petit menu');
      const mode = await lire(() => window.jeu.session.outil);
      await t.toucher(q);
      verifier(await lire((x) => { const { session: s } = window.jeu; return !s.roulette.ouverte && s.outil === x && !s.tiroir; }, mode), 'toucher à côté ferme le petit menu, et rien d’autre');
    },
    /** « Ce que je fais » : déplie cette partie, « suite » ou « seul ». */
    async deplierFile(quoi) {
      const b = page.locator(`.carte-file [data-cle="file/pli-${quoi}"]`);
      await b.waitFor({ timeout: 10000 });
      if ((await b.getAttribute('aria-expanded')) !== 'true') await b.click();
      await attendre(500);
      verifier((await b.getAttribute('aria-expanded')) === 'true', `« ${quoi} » se déplie`);
    },
    /** Une ligne qui ouvre un autre petit menu : il reste ouvert. */
    async entrer(nom) {
      const la = await lire((x) => { const { roulette: r } = window.jeu.session; const c = r.tous.find((k) => k.nom.startsWith(x)); if (c) r.viserId(c.id); return !!c; }, nom);
      verifier(la, `un choix « ${nom} » (${await t.crans()})`);
      await attendre(450);
      const b = await page.locator('.cran.vise').boundingBox();
      await t.poser({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
      await attendre(450);
    },
    /** D'un seul geste : tenir, glisser jusqu'à cette ligne (la dernière, au-delà) ou loin « dehors », lever. `pause` : juste avant de lever. */
    async tenirEtGlisser(p, n, pause) {
      if (t.souris) { await page.mouse.move(p.x, p.y); await page.mouse.down(); } else await envoyer('touchStart', [p]);
      await attendre(700);
      await t.ouvert();
      await attendre(100);
      let q;
      if (n === 'dehors') q = await lire(() => { const { place: b } = window.jeu.session.roulette; const [g, d] = [b.x, innerWidth - b.x - b.l]; const [h, s] = [b.y, innerHeight - b.y - b.h]; const x = Math.max(g, d); const y = Math.max(h, s); return x > y ? { x: g > d ? b.x - x * 0.8 : innerWidth - x * 0.2, y: b.y + b.h / 2 } : { x: b.x + b.l / 2, y: h > s ? b.y - y * 0.8 : innerHeight - y * 0.2 }; });
      else {
        const id = await lire((k) => { const c = window.jeu.session.roulette.crans; return c[Math.min(k, c.length - 1)].id; }, n);
        const b = await page.locator(`.roulette [data-cran="${id}"]`).boundingBox();
        q = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
      }
      const en = (k) => ({ x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k });
      if (t.souris) await page.mouse.move(q.x, q.y, { steps: 10 });
      else for (let k = 1; k <= 10; k++) { await envoyer('touchMove', [en(k / 10)]); await page.waitForTimeout(16); }
      if (pause) await pause();
      if (t.souris) await page.mouse.up(); else await envoyer('touchEnd', []);
      await attendre(300);
    },
    /** Un geste vif, en deux positions : ce que fait un pouce pour tourner une page. */
    async effleurer(a, b) {
      await Promise.all([envoyer('touchStart', [a]), envoyer('touchMove', [{ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }]), envoyer('touchMove', [b]), envoyer('touchEnd', [])]);
      await attendre(400);
    },
    /** Appui long, sans bouger. */
    async long(p) {
      await envoyer('touchStart', [p]);
      await attendre(700);
      await envoyer('touchEnd', []);
      await attendre(360);
    },
    /** Suit les points ; `pause` : appelé juste avant de lever le doigt. */
    async glisser(points, pause) {
      await envoyer('touchStart', [points[0]]);
      for (let i = 1; i < points.length; i++) {
        for (let k = 1; k <= 8; k++) {
          await envoyer('touchMove', [{ x: points[i - 1].x + ((points[i].x - points[i - 1].x) * k) / 8, y: points[i - 1].y + ((points[i].y - points[i - 1].y) * k) / 8 }]);
          await page.waitForTimeout(12);
        }
      }
      if (pause) await pause();
      await envoyer('touchEnd', []);
      await attendre(300);
    },
    async deux(centre, angle, facteur, pause) {
      const doigts = (k) => [1, -1].map((s) => {
        const a = 0.5 + angle * k;
        const r = 62 * (1 + (facteur - 1) * k) * s;
        return { x: centre.x + Math.cos(a) * r, y: centre.y + Math.sin(a) * r };
      });
      await envoyer('touchStart', [doigts(0)[0]]);
      await envoyer('touchStart', doigts(0));
      for (let k = 1; k <= 14; k++) {
        await envoyer('touchMove', doigts(k / 14));
        await attendre(14);
      }
      if (pause) await pause();
      await envoyer('touchEnd', []);
      await attendre(300);
    },
    /** Touche un bouton par son texte, comme un doigt : il doit être visible et rien ne doit le couvrir. */
    async bouton(texte, dans = '#jeu') {
      if (dans === '.outils' && texte === 'Catalogue') {
        await t.bouton('Menu', '.outils');
        await lire(() => document.querySelector('[data-cle="menu/catalogue"]').scrollIntoView({ block: 'nearest' }));
        const b = await lire(() => { const r = document.querySelector('[data-cle="menu/catalogue"]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
        return t.poser(b);
      }
      if ((dans === '#jeu' || dans === '.outils') && PRINCIPAUX.includes(texte)) await t.main.barre();
      const trouver = () => lire(([sel, tx]) => {
        const la = [...document.querySelectorAll(`${sel} button`)].filter((x) => x.offsetParent && !x.disabled);
        const b = la.find((x) => [x.querySelector('b, span:last-child') ?? x, x].some((y) => y.textContent.replace(/\u00a0/g, ' ').trim() === tx)) ?? la.find((x) => x.getAttribute('aria-label') === tx);
        if (!b) return null;
        b.scrollIntoView({ block: 'nearest', inline: 'center' });
        const r = b.getBoundingClientRect();
        const p = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
        const dessus = document.elementFromPoint(p.x, p.y);
        // En haut de l'écran, le doigt a plus de place que l'œil n'en voit (`::before`).
        const sous = b.closest('.haut, .rangee-vie') ? getComputedStyle(b, '::before') : null;
        return { ...p, l: Math.max(r.width, parseFloat(sous?.width) || 0), h: Math.max(r.height, parseFloat(sous?.height) || 0), couvert: !b.contains(dessus) && dessus?.className };
      }, [dans, texte]);
      let b = await trouver();
      // La barre peut encore être celle d'avant : on lui laisse le temps de se redessiner.
      for (let k = 0; !b && k < 5; k++) { await attendre(120); b = await trouver(); }
      verifier(b, `un bouton « ${texte} » dans ${dans}`);
      await attendre(230);
      const c = await trouver();
      verifier(c.couvert === false, `« ${texte} » n’est pas couvert (par ${c.couvert})`);
      verifier(c.l >= 43.5 && c.h >= 43.5, `« ${texte} » fait au moins 44 px (${c.l.toFixed(0)} × ${c.h.toFixed(0)})`);
      await t.poser(c);
    },
    /** Construire, Maison, Mur, Tracer ; puis un toucher par coin (m). */
    async murs(points) {
      await t.main.matiere('Mur');
      for (const [x, y] of points) await t.toucher(await m(x, y));
    },
    /** Une pièce : quatre murs, sans la porte proposée, puis on garde et on la choisit. */
    async piece(x0, y0, x1, y1) {
      await t.murs([[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]);
      await t.bouton('Plus tard', '.outils');
      await t.main.finir();
      await t.toucher(await m((x0 + x1) / 2, (y0 + y1) / 2));
    },
  };
  t.main = mainDe({ lire, attendre, toucher: (p) => t.poser(p) });
  return t;
}

/** Le message du haut tient en deux lignes : on le touche pour l'ouvrir en entier, avec ses boutons. */
async function ouvrirMessage(o) {
  if (await o.page.locator('.ligne-message.court').isVisible()) await taper(o, '.ligne-message.court > :not([hidden]).offre-tard > .titre-annonce, .ligne-message.court > :not([hidden]) > .alerte-grave');
  await o.attendre(300);
}
/** « Plus tard » sur la proposition affichée ; faux s'il n'y en a pas. */
async function remettre(o) {
  if (!(await o.page.locator('.offre-vie').isVisible())) return false;
  await ouvrirMessage(o);
  await o.page.locator('.offre-vie button:visible', { hasText: 'Plus tard' }).first().click({ timeout: 3000 }).catch(() => {});
  return true;
}

/** Laisse passer des heures de jeu d'un coup, puis jusqu'à ce que `fini` (une fonction de la page) soit vrai. */
/** `partie.avancer(1)` : une seconde réelle. */
const passer = (page, heures, fini) => page.evaluate(([h, f]) => {
  const { partie } = window.jeu.session;
  const { vitesse } = partie.etat.horloge;
  const test = f ? new Function(`return (${f})()`) : () => false;
  partie.reglerVitesse(5);
  // Une seconde de jeu à la fois, sur l'heure du jeu : la durée d'une journée peut changer.
  const heure = () => (partie.etat.horloge.jour ?? 0) * 24 + partie.etat.horloge.heure;
  const debut = heure();
  for (let k = 0; k < h * 60 && heure() - debut < h && !test(); k++) partie.avancer(1);
  partie.reglerVitesse(vitesse);
  return !f || test();
}, [heures, fini ? String(fini) : null]);

/** Rien ne dépasse ni ne se chevauche parmi les barres. */
const controlerPlace = (t, ou) => t.lire((nom) => {
  const vus = ['.haut', '.outils', '.tiroir'].map((s) => document.querySelector(s)).filter((e) => e && !e.hidden && e.offsetParent !== null && getComputedStyle(e).visibility !== 'hidden');
  const r = vus.map((e) => [e.className, e.getBoundingClientRect()]);
  const fautes = [];
  for (const [c, a] of r) if (a.left < -1 || a.top < -1 || a.right > innerWidth + 1 || a.bottom > innerHeight + 1) fautes.push(`${nom} : ${c} dépasse de l’écran`);
  r.forEach(([c, a], i) => r.slice(i + 1).forEach(([d, b]) => {
    if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) fautes.push(`${nom} : ${c} chevauche ${d}`);
  }));
  const tiroir = document.querySelector('.tiroir');
  if (!tiroir.hidden) {
    const b = tiroir.getBoundingClientRect();
    const part = (b.width * b.height) / (innerWidth * innerHeight);
    // Le menu se lit en entier ; la fenêtre d'un atelier suit la règle de toutes les fenêtres (la moitié au plus) ; la liste d'un modèle montre quatre lignes, son prix et son bouton. Les cases, elles, laissent voir la carte.
    if (part > (tiroir.querySelector('.menu') ? 0.62 : tiroir.querySelector('.atelier') ? 0.495 : tiroir.querySelector('.liste-k:not([hidden]), .presse-k [aria-expanded="true"]') || innerHeight < 700 ? 0.56 : innerHeight < 800 ? 0.43 : 0.42)) fautes.push(`${nom} : le tiroir couvre ${Math.round(part * 100)} % de l’écran`);
  }
  for (const e of document.querySelectorAll('#jeu button')) {
    // « Fermer » d'un petit menu n'est que pour le lecteur d'écran : le doigt ne peut pas le toucher.
    if (!e.offsetParent || getComputedStyle(e).visibility === 'hidden' || e.matches('.fermer-voix') || (e.closest('.tiroir > .tete') && document.querySelector('.tiroir .atelier'))) continue;
    const b = e.getBoundingClientRect();
    // Les petits menus sont serrés exprès : leurs lignes font toute la largeur.
    const mini = e.closest('.roulette, .carte-file') || e.matches('.ecarter-alerte') ? 36 : 43.5;
    // En haut de l'écran, plus petits à l'œil que sous le doigt : ce qui répond compte (`::before`).
    const autour = e.closest('.haut, .rangee-vie, .question-cran, .outils-bulle, .boutons-crans') ? getComputedStyle(e, '::before') : null;
    const sous = (cote) => Math.max(b[cote], parseFloat(autour?.[cote]) || 0);
    if (sous('width') < mini || sous('height') < mini) fautes.push(`${nom} : bouton « ${e.textContent || e.getAttribute('aria-label')} » de ${b.width.toFixed(0)} × ${b.height.toFixed(0)} px`);
    for (const s of e.querySelectorAll('span, b')) if (s.clientWidth > 1 && (s.scrollWidth > s.clientWidth + 1 || s.getBoundingClientRect().right > b.right + 1)) fautes.push(`${nom} : « ${s.textContent} » est coupé`);
  }
  return fautes;
}, ou);

async function partie(vue) {
  const { contexte, page, t } = await ouvrir(vue);
  let n = 0;
  const photo = async (nom, attendreNet = true) => {
    if (attendreNet) await t.net(`${vue}, ${nom}`);
    // Les vignettes d'un tiroir se peignent une à une.
    await t.attendre(attendreNet ? 700 : 60);
    erreurs.push(...(await controlerPlace(t, `${vue}, ${nom}`)));
    await page.screenshot({ path: join(sortie, `${vue}-${String(++n).padStart(2, '0')}-${nom}.png`) });
  };
  const m = t.m;
  const maisons = async () => (await t.etat()).maisons;

  await photo('depart');
  verifier(await terrainEntier(t.lire), 'au départ, tout le terrain est visible');
  verifier(await t.lire(() => document.documentElement.classList.contains('mode-doigt') && !document.querySelector('[data-touche]')), 'au doigt, aucune touche de clavier montrée');

  // ── Reculer un peu en pinçant
  const milieu = vue === 'portrait' ? { x: 195, y: 400 } : { x: 380, y: 200 };
  const echelle = () => t.lire(() => window.jeu.session.camera.vue.echelle);
  const zoomer = async (voulue, ou = milieu) => t.deux(ou, 0, voulue / (await echelle()));
  await t.main.section('maison');
  await zoomer(vue === 'portrait' ? 25 : 30);
  verifier(Math.abs((await echelle()) - (vue === 'portrait' ? 25 : 30)) < 1.5, 'deux doigts zooment la carte');

  // ── Deux pièces accolées
  await t.piece(6, 6, 11, 10);
  let [maison] = await maisons();
  verifier(maison?.pieces.length === 1, 'une première pièce');
  await photo('piece');
  await photo('plus');
  await t.murs([[11, 6], [14, 6], [14, 10], [11, 10]]);
  await t.bouton('Plus tard', '.outils');
  await t.main.finir();
  await t.toucher(await m(12.5, 8));
  [maison] = await maisons();
  verifier((await maisons()).length === 1 && maison.pieces.length === 2, 'deux pièces dans la même maison');

  // ── Tirer un mur de la pièce choisie
  await t.glisser([await m(14, 8), await m(14.8, 8.1), await m(15.03, 8.1)], () => photo('mur-tire', false));
  await t.toucher(await m(12.5, 8));
  verifier(Math.max(...(await maisons())[0].pieces[1].contour.map((p) => p.x)) - 9 > -0.02, 'le mur de droite a reculé d’un mètre');

  // ── Sol, murs, toit
  await t.main.agir('Sol');
  await photo('sol');
  await t.main.modele('Dalles de pierre');
  await t.toucher(await m(8.5, 8.7));
  await t.main.agir('Sol');
  await t.main.modele('Plancher de bois');
  await t.main.agir('Murs');
  await t.main.modele('Colombages et torchis');
  await t.main.agir('Toit');
  await t.main.modele('Tuiles rouges');
  await photo('toit');
  [maison] = await maisons();
  verifier(maison.toit === 'tuiles' && maison.pieces.map((p) => p.sol).sort().join() === 'bois,pierre', 'toit et sols choisis');

  // ── Une porte dehors, deux fenêtres
  await t.main.modele('Porte de planches');
  await photo('porte-en-main', false);
  await t.toucher(await m(8, 10));
  await t.main.modele('Baie à volet de bois');
  await t.toucher(await m(8, 6));
  await t.toucher(await m(13, 6));
  await t.main.finir();
  [maison] = await maisons();
  verifier(maison.ouvertures.map((o) => o.type).sort().join() === 'fenetre,fenetre,porte', 'une porte et deux fenêtres');
  await t.toucher(await m(8, 10));
  await t.main.agir('Modèle');
  await photo('modele-porte');
  await t.main.modele('Porte de chêne');
  verifier((await maisons())[0].ouvertures.some((o) => o.style === 'porte_chene'), 'porte de chêne');

  // ── Meubles
  await t.main.section('dormir');
  await photo('tiroir-meubles');
  verifier(await t.lire(() => [...document.querySelectorAll('.sections-k button')].map((b) => b.textContent).join()) === 'Récents,Maison,Dormir,Manger,Ranger,Cuisiner,Décorer,Établis,Ateliers,Champs,Animaux,Arbres,Fleurs,Clôtures,Village', 'les sections, dans l’ordre du carnet ; ni Zones ni Terrain dans l’Atelier');
  const poser = async (nom, x, y) => {
    await t.main.modele(nom);
    const avant = (await t.etat()).meubles.length;
    await t.toucher(await m(x, y));
    verifier((await t.etat()).meubles.length === avant + 1, `${nom} posé`);
    await t.main.finir();
  };
  await poser('Lit en bois', 13.8, 7.6);
  await poser('Table en bois', 8.4, 8.3);
  await poser('Chaise', 8, 7.4);
  await poser('Chaise', 8.8, 7.4);
  await poser('Âtre en pierre', 6.8, 8);
  await poser('Bougie', 8.4, 8.3);
  // Une chaise tirée du tiroir jusqu'à la carte.
  const nb = (await t.etat()).meubles.length;
  await t.main.section('manger');
  const but = await t.main.avantCarte(await m(8.4, 9.3));
  const carte = await t.lire(() => {
    const b = [...document.querySelectorAll('.case-k')].find((x) => x.querySelector('b').textContent === 'Banc');
    b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await t.glisser([carte, vue === 'portrait' ? { x: carte.x, y: but.y } : { x: but.x, y: carte.y }, but], () => photo('tire-du-tiroir', false));
  await t.main.apresCarte();
  verifier((await t.etat()).meubles.length === nb + 1, 'un banc tiré du tiroir');
  await t.main.finir();

  // ── Tourner un meuble à deux doigts
  await t.toucher(await m(13.8, 7.6));
  const lit = (await t.etat()).meubles.find((x) => x.type === 'lit_bois');
  // Son petit menu se tient à côté : « Déplacer » lui laisse la place des doigts.
  await t.main.agir('Déplacer');
  await t.deux(await m(13.8, 7.6), 0.8, 1, () => photo('tourne', false));
  await t.main.clic('.outils .terminer');
  const tourne = (await t.etat()).meubles.find((x) => x.type === 'lit_bois');
  verifier(Math.abs(tourne.angle - lit.angle) > 0.7, 'le lit a tourné');
  await t.bouton('Annuler', '.haut');
  verifier((await t.etat()).meubles.find((x) => x.type === 'lit_bois').angle === lit.angle, 'annuler le remet');
  await t.bouton('Refaire', '.haut');
  verifier((await t.etat()).meubles.find((x) => x.type === 'lit_bois').angle === tourne.angle, 'refaire le retourne');
  await t.bouton('Annuler', '.haut');
  // Toucher un meuble posé ouvre son petit menu : Modèle montre ses dessins et les autres versions.
  const table = () => t.lire(() => window.jeu.session.partie.etat.meubles.find((x) => x.type === 'table_bois' || x.type === 'table_ciree'));
  await t.main.ouvrir();
  await t.toucher(await m(8.4, 8.3 + 0.2));
  verifier(await page.locator('.modif-k').isVisible(), 'son petit menu s’ouvre');
  await photo('menu-meuble');
  if ((await t.lire(() => window.jeu.session.partie.etat.meubles.find((x) => x.id === window.jeu.session.selection.cible.meubleId).type)) === 'table_bois') {
    await t.main.agir('Modèle');
    await photo('modeles');
    verifier(await page.locator('.fort-k').isDisabled(), 'le modèle qu’elle a déjà : rien à changer');
    await t.main.clic('.look-k[data-cle="look/1"]');
    await t.main.clic('.fort-k');
    verifier((await table()).modele === 1, 'le modèle change sur place');
    await t.main.agir('Modèle');
    await t.main.modele('Table cirée');
    await t.attendre(300);
    await photo('et-l-ancien');
    await t.bouton('L’enlever', '.dialogue');
    await t.attendre(300);
    verifier((await table()).type === 'table_ciree', 'une table plus riche prend sa place');
  }
  await photo('meubles');

  // ── Jardin
  await t.main.section('ateliers');
  await t.main.modele('Pommier');
  await t.toucher(await m(4, 12.6));
  await t.main.finir();
  await t.main.section('village');
  await photo('village');
  await t.main.modele('Puits');
  await t.toucher(await m(15.6, 12.6));
  await t.main.finir();
  await t.main.modele('Lampadaire');
  await t.toucher(await m(9.6, 12));
  await t.main.finir();
  verifier((await t.etat()).exterieurs.map((x) => x.type).join() === 'pommier,puits,lampadaire', 'pommier, puits, lampadaire');
  await t.main.modele('Clôture de piquets');
  for (const [x, y] of [[5, 13.8], [12, 13.4]]) await t.toucher(await m(x, y));
  await t.toucher(await m(14.6, 13.8));
  await photo('cloture-tracee', false);
  verifier((await t.etat()).traces.length === 1 && (await t.etat()).traces[0].trace.length === 3, 'une clôture de trois coins');
  await t.main.finir();
  await t.main.finir();
  await photo('jardin');

  // ── Une pancarte, dont on écrit le texte
  const ecrire = async (texte) => {
    for (const c of texte) await page.keyboard.insertText(c);
    await t.attendre(120);
  };
  const texte = async () => (await t.etat()).exterieurs.find((x) => 'texte' in x)?.texte;
  {
  await t.main.modele('Panneau');
  await t.toucher(await m(12.3, 12.2));
  verifier(await t.lire(() => /INPUT|TEXTAREA/.test(document.activeElement.tagName)), 'le champ d’écriture s’ouvre tout seul');
  await ecrire('Ferme des Tilleuls');
  verifier((await texte()) === undefined, 'rien n’est enregistré avant de valider');
  await photo('ecriture');
  await t.bouton('Valider', '.ecriture');
  verifier((await texte()) === 'Ferme des Tilleuls', 'le texte est écrit');
  await t.attendre(400);
  const vueAvant = await t.lire(() => ({ ...window.jeu.session.camera.vue }));
  await t.bouton('Regarder', '.outils');
  await t.toucher(await m(4, 15.4));
  await zoomer(20, await m(12.3, 12.2));
  await photo('pancarte-de-loin');
  await zoomer(52, await m(12.3, 12.2));
  await photo('pancarte-bulle');
  await t.long(await m(12.3, 12.2));
  await t.main.agir('Écrire');
  await page.keyboard.press('End');
  await ecrire(' !');
  await page.keyboard.press('Enter');
  await t.attendre(400);
  verifier((await texte()) === 'Ferme des Tilleuls !', 'le texte est modifié');
  await t.bouton('Annuler', '.haut');
  verifier((await texte()) === 'Ferme des Tilleuls', 'un seul pas pour revenir au texte d’avant');
  await t.lire((v) => Object.assign(window.jeu.session.camera.vue, v), vueAvant);
  }

  // ── Catalogue : poser depuis une fiche
  await t.bouton('Catalogue', '.outils');
  await photo('catalogue');
  await t.bouton('Meubles', '.catalogue');
  await t.bouton('Tonneau', '.catalogue');
  await photo('fiche');
  await t.lire(() => document.querySelector('.catalogue .cout').scrollIntoView());
  await photo('fiche-prix');
  await t.bouton('Poser', '.catalogue');
  await t.toucher(await m(12, 9.2));
  verifier((await t.etat()).meubles.some((x) => x.type === 'tonneau'), 'tonneau posé depuis sa fiche');
  await t.main.finir();

  // ── Regarder : toit fermé, puis ouvert
  await t.bouton('Regarder', '.outils');
  await t.toucher(await m(4, 15.2));
  await photo('regarder-toit');
  await t.toucher(await m(9, 8));
  const visite = () => t.lire(() => { const { session: s } = window.jeu; return { ouverts: s.toitsOuverts().length, choix: s.selection.cible, etage: document.querySelector('.outils[data-etage]').dataset.etage, outil: s.outil }; });
  let v = await visite();
  verifier(v.ouverts === 1 && !v.choix && v.etage === 'principale', 'toucher une maison ouvre son toit, sans rien choisir');
  await photo('regarder-ouvert');
  await t.toucher(await m(4, 15.2));
  verifier((await visite()).ouverts === 1, 'le toit reste ouvert');
  await t.long(await m(9, 8));
  v = await visite();
  verifier(v.outil !== 'regarder' && v.choix && await page.locator('.modif-k').isVisible(), 'un appui long ouvre Construire sur la chose');
  await photo('modifier');
  await t.bouton('Regarder', '.outils');
  verifier((await visite()).ouverts === 1 && !(await visite()).choix, 'de retour, la maison est comme on l’avait laissée');
  // Portes et volets : un toucher les ouvre ou les ferme, sans pas d'annulation et sans toucher au toit.
  const battant = (type) => t.lire((x) => {
    const { etat } = window.jeu.session.partie;
    for (const m of etat.maisons) for (const o of m.ouvertures) {
      if (o.type !== x || (x === 'fenetre' && o.style !== 'volet_bois')) continue;
      const c = m.pieces.find((p) => p.id === o.pieceId).contour;
      const [a, b] = [c[o.cote], c[(o.cote + 1) % c.length]];
      const q = { x: a.x + (b.x - a.x) * o.position, y: a.y + (b.y - a.y) * o.position };
      return { id: o.id, x: m.x + q.x * Math.cos(m.angle) - q.y * Math.sin(m.angle), y: m.y + q.x * Math.sin(m.angle) + q.y * Math.cos(m.angle) };
    }
    return null;
  }, type);
  const etatBattant = (id) => t.lire((x) => { const { portes, volets } = window.jeu.session.partie.etat; return portes?.[x]?.ouverte ? 'ouverte' : (volets?.[x] ?? 'fermée'); }, id);
  const [porte, fenetre] = [await battant('porte'), await battant('fenetre')];
  verifier(porte && fenetre, 'une porte et une fenêtre à volets');
  await t.toucher(await m(porte.x, porte.y));
  verifier((await etatBattant(porte.id)) === 'ouverte' && (await visite()).ouverts === 1, 'toucher une porte l’ouvre, le toit ne bouge pas');
  await t.toucher(await m(fenetre.x, fenetre.y));
  const volets = await etatBattant(fenetre.id);
  verifier(volets === 'ferme' || volets === 'ouvert', 'toucher des volets les bascule');
  await photo('porte-ouverte');
  await t.bouton('Annuler', '.haut');
  verifier((await etatBattant(porte.id)) === 'ouverte', 'Annuler ne referme pas la porte');
  await t.bouton('Refaire', '.haut');
  await t.toucher(await m(porte.x, porte.y));
  verifier((await etatBattant(porte.id)) === 'fermée', 'la retoucher la ferme');
  await t.toucher(await m(porte.x, porte.y));
  // Les habitudes de la maison, elles, s'annulent.
  const habitude = () => t.lire(() => window.jeu.session.partie.etat.maisons[0].habitude ?? 'sortie');
  await t.main.section('maison');
  await t.toucher(await m(7, 9.4));
  await t.main.agir('Volets');
  await t.bouton('La nuit', '.tiroir');
  verifier((await habitude()) === 'nuit', 'une habitude réglée');
  await photo('habitudes');
  await t.bouton('Annuler', '.haut');
  verifier((await habitude()) === 'sortie', 'habitude annulée');
  await t.bouton('Refaire', '.haut');
  verifier((await habitude()) === 'nuit', 'habitude refaite');
  await t.bouton('Regarder', '.outils');
  verifier((await etatBattant(porte.id)) === 'ouverte', 'la porte est restée ouverte');
  await t.bouton('Menu', '.outils');
  await t.bouton('Fermer', '.tiroir');
  verifier((await visite()).ouverts === 0, 'tous les toits refermés');

  // ── La nuit, avec le curseur d'heure
  if ((await t.main.ou()).tiroir !== 'menu') await t.bouton('Menu', '.outils');
  await photo('menu');
  await t.bouton('Pause', '.tiroir');
  // La feuille a glissé jusqu'aux toits : l'heure est tout en haut.
  const c = await t.lire(() => {
    document.querySelector('.curseur').scrollIntoView({ block: 'center' });
    const r = document.querySelector('.curseur').getBoundingClientRect();
    const h = Number(document.querySelector('.curseur').value);
    const px = (v) => r.x + 8 + ((r.width - 16) * v) / 24;
    // Un trajet assez long pour être un vrai glissement, d'où que l'on parte.
    return { y: r.y + r.height / 2, de: px(Math.min(h, 12)), a: px(22.5) };
  });
  await t.glisser([{ x: c.de, y: c.y }, { x: c.a, y: c.y }]);
  verifier(Math.abs((await t.etat()).horloge.heure - 22.5) < 1.2, `il est environ 22 h 30 (${(await t.etat()).horloge.heure})`);
  await t.attendre(1400);
  await photo('nuit-menu');
  // La feuille du Menu monte haut : on touche le milieu de ce qui reste de la carte.
  await t.toucher(await t.lire(() => { const { zone: z } = window.jeu.session.camera; return { x: (z.x0 + z.x1) / 2, y: (z.y0 + z.y1) / 2 }; }));
  verifier((await t.lire(() => window.jeu.session.tiroir)) === null, 'toucher la carte referme le tiroir');
  await photo('nuit-toit');
  await t.toucher(await m(9, 8));
  await photo('nuit-ouvert');
  await t.main.section('dormir');
  await t.toucher(await m(13.8, 7.6));
  await photo('nuit-meuble');
  await t.main.section('maison');
  await t.toucher(await m(7, 9));
  await photo('nuit-batir');

  // ── Tourner l'écran sans rien perdre
  const selection = await t.lire(() => JSON.stringify(window.jeu.session.selection.cible));
  const autre = vue === 'portrait' ? 'paysage' : 'portrait';
  await page.setViewportSize(VUES[autre]);
  await t.attendre(400);
  await photo(`tourne-en-${autre}`);
  verifier((await t.lire(() => JSON.stringify(window.jeu.session.selection.cible))) === selection, 'la sélection survit à la rotation de l’écran');
  await page.setViewportSize(VUES[vue]);
  await t.attendre(400);

  // ── Recharger : tout revient
  const ranger = (v) => (Array.isArray(v) ? v.map(ranger) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, ranger(x)])) : v);
  const contenu = (e) => JSON.stringify(ranger([e.maisons, e.meubles, e.exterieurs, e.traces]));
  const avant = await t.etat();
  await page.reload();
  await entrer(page);
  await t.net();
  const apres = await t.etat();
  verifier(contenu(apres) === contenu(avant), 'la partie revient après rechargement');
  verifier((await etatBattant(porte.id)) === 'ouverte', 'la porte est toujours ouverte après rechargement');
  verifier((await texte()) === 'Ferme des Tilleuls', 'le texte de la pancarte aussi');
  verifier(Math.abs(apres.horloge.heure - avant.horloge.heure) < 0.1, 'l’heure aussi');
  await photo('recharge');
  await contexte.close();
}

/** Plans tout faits, aide, plan personnel, terrain neuf. */
async function menus(vue) {
  const { contexte, page, t } = await ouvrir(vue);
  const photo = async (nom) => {
    await t.net();
    await t.attendre(900);
    erreurs.push(...(await controlerPlace(t, `${vue}, ${nom}`)));
    await page.screenshot({ path: join(sortie, `${vue}-z-${nom}.png`) });
  };
  await t.bouton('Poser une maison toute faite');
  await photo('plans');
  await t.main.clic('.ligne-k', 'Maison d’artisan en L');
  await t.toucher(await t.m(10, 9));
  verifier((await t.etat()).maisons.length === 1, 'la maison toute faite est posée');
  verifier((await t.main.ou()).liste === 'case' && (await page.locator('.vise-k > .ligne-k > b').innerText()) === 'Maison d’artisan en L', 'la liste des maisons revient, sur elle');
  // La maison entière : au doigt, on tomberait sur une porte ou un meuble.
  const choisirMaison = async () => { await t.lire(() => { const { session: s } = window.jeu; s.changerOutil('batir'); s.ouvrir(null); s.selection.choisir({ genre: 'maison', maisonId: s.partie.etat.maisons[0].id }); s.version++; }); await t.attendre(250); };
  await t.main.finir();
  await choisirMaison();
  await t.main.agir('Déplacer');
  await t.deux(await t.m(10, 9), 0.55, 1, () => photo('maison-tournee'));
  await t.main.clic('.outils .terminer');
  verifier(Math.abs((await t.etat()).maisons[0].angle) > 0.4, 'la maison a tourné');
  await choisirMaison();
  await t.main.agir('Plan');
  await photo('garder');
  await t.bouton('Garder', '.dialogue');
  await photo('mes-plans');
  verifier((await t.lire(() => window.jeu.session.partie.plans.length)) === 1, 'un plan personnel');
  verifier(/Ma maison 1/.test(await page.locator('.rang-k.vise-k').innerText()), 'la liste des plans s’ouvre sur lui');
  await t.bouton('Menu', '.outils');
  await page.locator('[data-cle="menu/aide"]').tap();
  await t.attendre(300);
  await photo('aide');
  await t.bouton('Retour', '.aide');
  await t.bouton('Menu', '.outils');
  await t.bouton('Vider', '.tiroir');
  await photo('nouveau');
  await t.bouton('Tout vider', '.dialogue');
  verifier((await t.etat()).maisons.length === 0, 'terrain vidé');
  await t.attendre(700);
  verifier(await terrainEntier(t.lire), 'un nouveau terrain se montre en entier');
  await t.bouton('Annuler', '.haut');
  verifier((await t.etat()).maisons.length === 1, 'et retrouvé avec Annuler');
  await contexte.close();
}

/** Chaque sélection et chaque tiroir sur de petits écrans (G4, G6). */
async function petitsEcrans() {
  const lignes = [];
  for (const [l, haut] of [[320, 568], [568, 320], [360, 640], [360, 560], [390, 844], [640, 360], [844, 390]]) {
    const { contexte, page, t } = await ouvrir('portrait');
    await page.setViewportSize({ width: l, height: haut });
    await t.attendre(300);
    const nom = `${l}x${haut}`;
    const controler = async (quoi) => {
      const r = await t.lire(() => {
        const b = document.querySelector('.rangee');
        const cache = b.offsetParent && Math.max(b.scrollWidth - b.clientWidth, b.scrollHeight - b.clientHeight);
        return { cache, noms: [...b.children].map((x) => x.textContent) };
      });
      if (r.cache > 1) erreurs.push(`${nom}, ${quoi} : ${r.cache} px d’actions hors de vue (${r.noms.join(', ')})`);
      erreurs.push(...(await controlerPlace(t, `${nom}, ${quoi}`)));
    };
    await t.main.laCase('maison', 'Maison');
    await t.main.clic('.ligne-k', 'Maison d’artisan en L');
    await t.main.clic('.fort-k');
    const centre = await t.lire(() => { const z = window.jeu.session.camera.zone; return { x: (z.x0 + z.x1) / 2, y: (z.y0 + z.y1) / 2 }; });
    await t.toucher(centre);
    await controler('maison');
    const choisir = (genre) => t.lire((g) => {
      const { session: s } = window.jeu;
      const m = s.partie.etat.maisons[0];
      s.changerOutil(g === 'meuble' ? 'meubler' : 'batir');
      s.ouvrir(null);
      s.selection.choisir(g === 'piece' ? { genre: g, maisonId: m.id, pieceId: m.pieces[0].id } : g === 'coin' ? { genre: g, maisonId: m.id, coinId: m.coins[0].id } : g === 'pan' ? { genre: g, maisonId: m.id, murId: m.murs[0].id } : g === 'ouverture' ? { genre: g, maisonId: m.id, ouvertureId: m.ouvertures[0].id } : { genre: g, meubleId: s.partie.etat.meubles.find((x) => x.type === 'tapis')?.id ?? s.partie.etat.meubles[0].id });
    }, genre).then(() => t.attendre(120));
    for (const g of ['piece', 'coin', 'pan', 'ouverture', 'meuble']) {
      await choisir(g);
      await controler(g);
      verifier((await toutSeVoit(t.lire)).length > 1, `${nom} : tout le petit menu se voit (${g})`);
    }
    for (const main of [{ genre: 'exterieur', type: 'chene', modele: 0 }, { genre: 'exterieur', type: 'pancarte_piquet', modele: 0 }, { genre: 'trace', type: 'haie', modele: 0 }, { genre: 'ouverture', type: 'porte' }, { genre: 'mur' }, { genre: 'sol' }]) {
      await t.lire((m) => { const { session: s } = window.jeu; s.changerOutil(['ouverture', 'mur', 'sol'].includes(m.genre) ? 'batir' : 'jardin'); s.ouvrir(null); s.prendre(m); }, main);
      await t.attendre(120);
      await controler(`${main.type ?? main.genre} en main`);
      if (main.type === 'porte') await page.screenshot({ path: join(sortie, `taille-${nom}-porte.png`) });
      if (['ouverture', 'mur', 'sol'].includes(main.genre)) continue;
      await t.lire(() => { window.jeu.session.camera.recadrerTerrain(false); });
      const a = await t.m(2.5, 17.5);
      if (main.genre === 'trace') { await t.toucher(a); await t.toucher(await t.m(8, 17.5)); await controler('haie, chaîne en cours'); await t.lire(() => window.jeu.session.trace.terminer()); }
      else await t.toucher(main.type === 'chene' ? await t.m(3, 3.2) : await t.m(16.5, 17));
      await t.lire(() => { const { session: s } = window.jeu; s.finirEcriture(true); s.prendre(null); s.ouvrir(null); });
      await t.attendre(120);
      await controler(`${main.type} choisi`);
    }
    // Les noms des cases sont entiers, dans leur case.
    for (const id of await t.lire(() => window.jeu.session.construire.sections().map((x) => x.id))) {
      await t.main.section(id);
      const coupes = await t.lire(() => [...document.querySelectorAll('.case-k')].flatMap((c) => { const [a, b] = [c.getBoundingClientRect(), c.querySelector('b').getBoundingClientRect()]; const r = document.createRange(); r.selectNodeContents(c.querySelector('b')); const x = r.getBoundingClientRect(); return b.bottom > a.bottom - 1 || x.bottom > a.bottom - 1 || x.left < a.left || x.right > a.right ? [`${c.querySelector('b').textContent} ${JSON.stringify([a, b, x].map((q) => [q.left, q.right, q.top, q.bottom].map((v) => Math.round(v * 10) / 10)))}`] : []; }));
      if (coupes.length) erreurs.push(`${nom}, section ${id} : noms hors de leur case, ${coupes.join(', ')}`);
    }
    await t.main.barre();
    // Part de la carte couverte par chaque tiroir.
    const parts = {};
    const listes = { 'cases': null, 'liste': 'Mur', 'prix': 'Fenêtre' };
    for (const tiroir of [...Object.keys(listes), 'murs', 'battants', 'menu']) {
      if (tiroir === 'menu') { await t.main.barre(); await t.bouton('Menu', '.outils'); } else if (tiroir in listes) { await (listes[tiroir] ? t.main.laCase('maison', listes[tiroir]) : t.main.section('maison')); } else { await choisir('piece'); await t.main.agir(tiroir === 'murs' ? 'Murs' : 'Volets'); }
      await t.attendre(260);
      parts[tiroir] = await t.lire(() => {
        const r = (s) => document.querySelector(s).getBoundingClientRect();
        const [d, o, h] = [r('.tiroir'), r('.outils'), r('.haut .heure')];
        // En paysage, il prend la place de la barre : on compte sur tout l'écran.
        const carte = innerWidth > innerHeight ? innerWidth * innerHeight : innerWidth * (o.top - h.bottom);
        return Math.round((d.width * d.height * 1000) / carte) / 10;
      });
      erreurs.push(...(await controlerPlace(t, `${nom}, tiroir ${tiroir}`)));
      if (parts[tiroir] > (tiroir === 'menu' ? 67 : tiroir === 'cases' && haut > 700 ? 50 : tiroir === 'battants' ? 40 : 73)) erreurs.push(`${nom} : le tiroir ${tiroir} couvre ${parts[tiroir]} % de la carte`);
      if (tiroir !== 'battants') {
        await t.attendre(700);
        await page.screenshot({ path: join(sortie, `taille-${nom}-${tiroir}.png`) });
      }
    }
    lignes.push({ écran: nom, ...parts });
    await contexte.close();
  }
  console.log('Part de la carte couverte par chaque tiroir (%) :');
  console.table(lignes);
  // Fenêtres minuscules : rien ne dépasse.
  for (const largeur of [320, 280]) {
    const { contexte, page, t } = await ouvrir('portrait');
    await page.setViewportSize({ width: largeur, height: 568 });
    await t.attendre(400);
    erreurs.push(...(await controlerPlace(t, `${largeur} px`)));
    await t.main.section('maison');
    await t.attendre(300);
    erreurs.push(...(await controlerPlace(t, `${largeur} px, Bâtir`)));
    const dehors = await t.lire(() => [...document.querySelectorAll('.haut button, .outils button')].filter((b) => b.offsetParent).filter((b) => { const r = b.getBoundingClientRect(); return r.right > innerWidth + 0.5 || r.left < -0.5 || !b.getAttribute('aria-label') || !b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }).length);
    verifier(dehors === 0, `à ${largeur} px, tous les boutons du haut et du bas sont entiers, libres et nommés`);
    await page.screenshot({ path: join(sortie, `taille-${largeur}.png`) });
    await contexte.close();
  }
}

/** Le choix de la taille, sur chaque écran : les quatre pays se lisent en entier, se touchent, et « Créer » reste à portée. */
async function ecranDesTailles() {
  for (const [l, haut] of [[320, 568], [360, 640], [390, 844], [844, 390], [1366, 768]]) {
    const contexte = await navigateur.newContext({ viewport: { width: l, height: haut }, deviceScaleFactor: 2, isMobile: l < 1000, hasTouch: l < 1000, locale: 'fr-FR' });
    const page = await contexte.newPage();
    derniere = page;
    page.on('pageerror', (e) => erreurs.push(`tailles ${l}x${haut} : ${e.stack}`));
    await page.goto(adresse);
    await entrer(page, 'Nouveau pays');
    await page.locator('#nom-pays').fill('Essai');
    const cartes = page.locator('.entree.taille');
    verifier((await cartes.locator('b').evaluateAll((x) => x.map((b) => b.firstChild.textContent))).join() === 'Petit pays,Pays moyen,Grand pays,Très grand pays', `${l}x${haut} : quatre tailles`);
    for (let k = 0; k < 4; k++) {
      await cartes.nth(k).click();
      const r = await cartes.nth(k).evaluate((e) => { const b = e.getBoundingClientRect(); return { seul: document.querySelectorAll('.entree.taille[aria-pressed="true"]').length === 1 && e.getAttribute('aria-pressed') === 'true', dedans: b.left >= 0 && b.right <= innerWidth + 0.5, coupe: e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1 }; });
      verifier(r.seul && r.dedans && !r.coupe, `${l}x${haut}, taille ${k + 1} : ${JSON.stringify(r)}`);
    }
    verifier(/téléphone récent/.test(await cartes.nth(3).innerText()), 'le très grand pays prévient');
    await page.screenshot({ path: join(sortie, `tailles-${l}x${haut}.png`) });
    await page.locator('.creer').scrollIntoViewIfNeeded();
    verifier(await page.locator('.creer').evaluate((e) => { const b = e.getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight + 0.5 && e.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)); }), `${l}x${haut} : « Créer » se touche`);
    await contexte.close();
  }
  console.log('Quatre tailles de pays, lisibles sur cinq écrans.');
}

/** Un pays de 2000 m, sur un petit téléphone : créé, vu en entier, rouvert, copié, recollé. */
async function tresGrandPays() {
  const contexte = await navigateur.newContext({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR' });
  const page = await contexte.newPage();
  derniere = page;
  page.on('console', (m) => m.type() === 'error' && erreurs.push(`très grand pays : ${m.text()}`));
  page.on('pageerror', (e) => erreurs.push(`très grand pays : ${e.stack}`));
  const lire = (f, a) => page.evaluate(f, a);
  const photo = async (nom) => {
    await page.waitForFunction(() => !window.jeu?.moteur || window.jeu.moteur.pret(), null, { timeout: 60000 });
    await page.waitForTimeout(700);
    await page.screenshot({ path: join(sortie, `tres-grand-${nom}.png`) });
  };
  await page.goto(`${adresse}#graine=42`);
  await entrer(page, 'Nouveau pays');
  await page.locator('#nom-pays').fill('Grandes Terres');
  await page.locator('.entree.taille').filter({ hasText: 'Très grand pays' }).click();
  await creerPays(page);
  verifier((await lire(() => window.jeu.session.partie.etat.terrain.largeur)) === 2000, 'un pays de 2000 m');
  await photo('arrivee');
  // Sur un écran si étroit, le panneau de la caravane pousse le terrain vers le haut, quelle que soit la taille du pays : seule sa largeur se vérifie.
  const large = await lire(() => { const { camera: c, partie } = window.jeu.session; const l = partie.etat.carte.possede.lignes.find((x) => x.length); return [c.versEcran({ x: l[0], y: 0 }).x, c.versEcran({ x: l[1], y: 0 }).x]; });
  verifier(large[0] >= 0 && large[1] <= 360 && large[1] - large[0] > 250, `à l’arrivée, on voit son terrain d’un bord à l’autre (${large.map(Math.round)})`);
  // Reculer à fond : le pays tient tout entier entre les barres.
  await lire(() => { const { camera: c } = window.jeu.session; c.zoomer({ x: 180, y: 370 }, 0.001); });
  const jeux = await lire(() => { const { camera: c } = window.jeu.session; const [a, b, z] = [c.versEcran({ x: 0, y: 0 }), c.versEcran({ x: 2000, y: 2000 }), c.zone]; return [a.x - z.x0, a.y - z.y0, z.x1 - b.x, z.y1 - b.y]; });
  verifier(Math.min(...jeux) > -0.5, `le pays entier tient à l’écran (${jeux.map(Math.round)})`);
  await photo('de-loin');
  await page.locator('.petite-carte').click();
  await photo('tiroir-carte');
  await lire(() => window.jeu.session.ouvrir(null));
  const memoire = () => lire(() => { const e = window.jeu.session.partie.etat; return JSON.stringify([e.carte.taille, e.carte.graine, e.carte.possede.lignes.length, e.carte.possede.lignes, e.simulation.personnes.map((p) => p.id)]); });
  const [quand, texte] = [await memoire(), await lire(() => window.jeu.session.partie.instantane())];
  await lire(() => window.jeu.session.partie.finir());
  await page.waitForTimeout(400);
  await page.reload();
  await page.waitForSelector('.accueil[data-lu="oui"]');
  verifier(/Très grand pays · /.test(await page.locator('.pays-garde').first().innerText()), 'la liste dit « Très grand pays »');
  // Copier avant de l'avoir ouvert : sa carte n'est pas encore en mémoire.
  await page.locator('.pays-garde .options').first().click();
  await page.locator('.dialogue button', { hasText: 'Faire une copie' }).click();
  await page.locator('.pays-garde b', { hasText: 'Grandes Terres (copie)' }).waitFor({ timeout: 60000 });
  await photo('mes-pays');
  await page.locator('.pays-garde').filter({ has: page.getByText('Grandes Terres', { exact: true }) }).locator('.entree').click();
  await page.waitForFunction(() => window.jeu?.moteur, null, { timeout: 60000 });
  verifier((await memoire()) === quand, 'le pays revient après rechargement');
  await contexte.close();
  // Le texte copié, recollé sur un autre appareil.
  const autre = await navigateur.newContext({ viewport: VUES.portrait, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR' });
  const la = await autre.newPage();
  derniere = la;
  la.on('pageerror', (e) => erreurs.push(`très grand pays recollé : ${e.stack}`));
  await la.goto(adresse);
  await entrer(la, 'Reprendre une partie copiée');
  await la.locator('.dialogue textarea').fill(texte);
  await la.locator('.dialogue .principal').click();
  await la.waitForFunction(() => window.jeu?.moteur, null, { timeout: 90000 });
  verifier(await la.evaluate(() => { const { partie } = window.jeu.session; return partie.nom === 'Grandes Terres' && partie.etat.terrain.largeur === 2000; }), 'le pays recollé garde son nom et sa taille');
  await autre.close();
  console.log('Très grand pays : créé, vu en entier, rouvert, copié et recollé.');
}

/** Dans un cadre isolé sans stockage : la partie se copie, puis se reprend dans une page neuve. */
async function emporter() {
  const contexte = await navigateur.newContext({ viewport: VUES.portrait, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR' });
  const isoler = async () => {
    const page = await contexte.newPage();
    derniere = page;
    page.on('pageerror', (e) => erreurs.push(`cadre isolé : ${e.stack}`));
    await page.route('**/cadre.html', (r) => r.fulfill({ contentType: 'text/html', body: '<meta name="viewport" content="width=device-width"><body style="margin:0"><iframe sandbox="allow-scripts" src="jeu.html" style="border:0;position:fixed;width:100%;height:100%"></iframe>' }));
    // Un cadre isolé n'a pas d'origine : le serveur d'essai doit accepter de lui donner les scripts.
    await page.route('**/*.{js,css}', async (r) => r.fulfill({ response: await r.fetch(), headers: { 'access-control-allow-origin': '*', 'content-type': r.request().url().endsWith('.css') ? 'text/css' : 'text/javascript' } }));
    await page.goto(adresse.replace('jeu.html', 'cadre.html'));
    await page.waitForTimeout(500);
    const cadre = page.frames()[1];
    await entrer(cadre);
    return { page, cadre };
  };
  const a = await isoler();
  verifier(await a.cadre.locator('.bandeau').getByText('Copier ma partie').isVisible(), 'sans stockage, le bandeau propose de copier la partie');
  await a.page.screenshot({ path: join(sortie, 'cadre-01-bandeau.png') });
  await a.cadre.evaluate(() => { const { session: s } = window.jeu; s.changerOutil('batir'); });
  await a.cadre.getByText('D’accord').tap();
  await a.page.touchscreen.tap(20, 300);
  await a.cadre.evaluate(() => window.jeu.session.ouvrirConstruire('maison'));
  await a.cadre.locator('.case-k[data-cle="maison"]').tap();
  await a.cadre.locator('.fort-k').tap();
  await a.page.waitForTimeout(400);
  await a.page.touchscreen.tap(195, 380);
  await a.page.waitForTimeout(200);
  await a.cadre.locator('.outils .terminer').tap();
  await a.page.waitForTimeout(400);
  const maisons = await a.cadre.evaluate(() => JSON.stringify(window.jeu.session.partie.etat.maisons));
  verifier(maisons.length > 10, 'une maison dans le cadre');
  while (await a.cadre.locator('.outils .revenir').isVisible()) { await a.cadre.locator('.outils .revenir').tap(); await a.page.waitForTimeout(150); }
  await a.cadre.locator('.outils[data-etage]').getByText('Menu').tap();
  await a.cadre.locator('[data-cle="menu/sauvegarder"]').tap();
  verifier(!(await a.cadre.getByText('Reprendre une partie copiée').count()), 'le Menu de l’Atelier copie seulement');
  verifier(/ne garde pas ta partie/.test(await a.cadre.locator('.dialogue').innerText()), 'la fenêtre avertit que la partie ne s’enregistre pas');
  verifier(!(await a.cadre.locator('.dialogue textarea').isVisible()), 'le long texte ne se montre pas');
  await a.cadre.evaluate(() => { document.execCommand = () => false; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(new Error('refusé')) } }); });
  await a.cadre.locator('.dialogue .principal:enabled').tap();
  await a.page.waitForTimeout(300);
  verifier(await a.cadre.locator('.dialogue textarea').isVisible(), 'copie refusée : le texte paraît');
  const texte = await a.cadre.locator('.dialogue textarea').inputValue();
  verifier(await a.cadre.evaluate(() => { const c = document.querySelector('.dialogue textarea'); return c.selectionEnd - c.selectionStart === c.value.length; }), 'et il est déjà choisi');
  verifier((await a.cadre.locator('.mot').textContent()).length > 5, 'la copie dit ce qui s’est passé');
  await a.page.screenshot({ path: join(sortie, 'cadre-02-copier.png') });
  await a.cadre.getByText('Fermer').tap();
  await a.cadre.evaluate(() => document.querySelector('.outils[data-etage] button:last-child').click());
  await a.cadre.evaluate(() => { window.jeu.session.ouvrir('menu'); });
  await a.cadre.locator('[data-cle="menu/aide"]').tap();
  verifier(/ne s’enregistre pas/.test(await a.cadre.locator('.aide').innerText()), 'l’aide dit que la partie ne s’enregistre pas');
  await a.page.close();
  const b = await isoler();
  // Le Menu de l'Atelier copie seulement ; on reprend une partie copiée depuis l'accueil.
  await b.cadre.getByText('D’accord').tap();
  await b.cadre.locator('.outils[data-etage]').getByText('Menu').tap();
  await b.cadre.locator('[data-cle="menu/pays"]').tap();
  await entrer(b.cadre, 'Reprendre une partie copiée');
  await b.cadre.locator('.dialogue textarea').fill('n’importe quoi');
  await b.cadre.locator('.dialogue .principal').tap();
  verifier(/pas une partie/.test(await b.cadre.locator('.mot').textContent()), 'un mauvais texte est refusé, sans fermer');
  await b.cadre.locator('.dialogue textarea').fill(texte);
  await b.cadre.locator('.dialogue .principal').tap();
  await b.page.waitForTimeout(600);
  const mettreEnOrdre = (v) => (Array.isArray(v) ? v.map(mettreEnOrdre) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, mettreEnOrdre(v[k])])) : v);
  const revenues = await b.cadre.evaluate(() => JSON.stringify(window.jeu.session.partie.etat.maisons));
  verifier(JSON.stringify(mettreEnOrdre(JSON.parse(revenues))) === JSON.stringify(mettreEnOrdre(JSON.parse(maisons))), 'la partie copiée revient dans une page neuve');
  await b.page.screenshot({ path: join(sortie, 'cadre-03-reprise.png') });
  await contexte.close();
  console.log('Partie copiée puis reprise dans un cadre isolé.');
}

/** Des endroits où chaque geste doit réussir sur le pays d'essai, cherchés avec les règles du jeu elles-mêmes. */
/** Les cases que couvre le pinceau de 7 m, posé au milieu des cases touchées. */
const peindre = (m, etat, points) => m.casesDuPinceau(etat, points.map((p) => ({ x: Math.floor(p.x) + 0.5, y: Math.floor(p.y) + 0.5 })), 3.5);
async function reperer() {
  const v = await createServer({ logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
  const [m, c] = [await v.ssrLoadModule('/src/modele/index.ts'), await v.ssrLoadModule('/src/carte/index.ts')];
  m.brancherCarte(c.generateur, c.climatPour);
  let trouve = null;
  for (let graine = 1; graine <= 60 && !trouve; graine++) trouve = essayerPays(m, graine);
  await v.close();
  verifier(trouve, 'un pays d’essai où tout peut se faire');
  return trouve;
}
/** Quatre murs d'un coin à l'autre font-ils une pièce ici ? */
function fermeUnePiece(m, etat, p, q) {
  const coins = [p, { x: q.x, y: p.y }, q, { x: p.x, y: q.y }, p];
  let r = { ok: true, etat };
  for (let i = 0; i < 4 && r.ok; i++) r = m.poserMur(r.etat, coins[i], coins[i + 1]);
  return r.ok && !!m.pieceSous(r.etat, { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
}
/** Un chemin de 2 m passe-t-il ici sans rien contourner ? */
const cheminLibre = (m, etat, a, b) => !m.devisSol(etat, m.casesPinceauSol(etat, [a, b], 2), 'terre_battue').refusees.length;
function essayerPays(m, graine) {
  const etat = m.nouvellePartieCarte({ taille: 'petite', graine });
  const b = m.boiteTerrain(etat);
  // Une bande à ajouter le long d'un côté : la première où une pièce tient.
  let bande = null;
  for (const [ax, ay, bx, by, dx, dy] of [[4, 3, 36, 3, 0, -6], [4, 37, 36, 37, 0, 6], [3, 4, 3, 36, -6, 0], [37, 4, 37, 36, 6, 0]]) {
    const depart = { x: b.x0 + ax, y: b.y0 + ay };
    const traits = [0, 1, 2].map((k) => [{ x: depart.x + (dx * (k + 1)) / 2, y: depart.y + (dy * (k + 1)) / 2 }, { x: b.x0 + bx + (dx * (k + 1)) / 2, y: b.y0 + by + (dy * (k + 1)) / 2 }]);
    const r = m.agrandirTerrain(etat, traits.flatMap((t) => peindre(m, etat, t)));
    if (!r.ok) continue;
    for (let y = b.y0 - 8; y < b.y1 + 4 && !bande; y++) for (let x = b.x0 - 8; x < b.x1 + 4 && !bande; x++) {
      const [p, q] = [{ x, y }, { x: x + 5, y: y + 4 }];
      const neuve = [p, q].every((z) => z.x < b.x0 || z.x > b.x1 || z.y < b.y0 || z.y > b.y1);
      if (neuve && fermeUnePiece(m, r.etat, p, q)) bande = { traits, piece: [p, q], apres: r.etat };
    }
    if (bande) break;
  }
  let route = null;
  for (let y = b.y0 + 4; y < b.y1 - 4 && !route; y += 2) if (cheminLibre(m, etat, { x: b.x0 + 8, y }, { x: b.x0 + 28, y: y + 2 })) route = [{ x: b.x0 + 8, y }, { x: b.x0 + 28, y: y + 2 }];
  if (!bande) return null;
  const { apres, ...lieux } = bande;
  // Le terrain de départ est dégagé : on va chercher deux buissons voisins en peignant jusqu'à eux.
  const tous = [];
  const large = { x0: b.x0 - 30, y0: b.y0 - 30, x1: b.x1 + 30, y1: b.y1 + 30 };
  for (const { bx, by } of m.blocsVisibles(apres, large)) for (const s of m.sauvagesDuBloc(apres, bx, by)) if (m.estBuisson(s)) tous.push({ id: s.id, x: s.x, y: s.y });
  const borne = (v, a, c) => Math.max(a, Math.min(c, v));
  let bosquet = null;
  for (const s of tous) for (const t of tous) {
    const d = Math.hypot(s.x - t.x, s.y - t.y);
    if (bosquet || d < 3 || d > 14) continue;
    const chemin = [[{ x: borne(s.x, b.x0 + 2, b.x1 - 2), y: borne(s.y, b.y0 + 2, b.y1 - 2) }, s], [s, t]].map((l) => l.map(({ x, y }) => ({ x, y })));
    const r = m.agrandirTerrain(apres, chemin.flatMap((l) => peindre(m, apres, l)));
    if (r.ok && [s, t].every((x) => m.estAMoi(r.etat, x.x, x.y) && m.natureSous(r.etat, x, { tolerance: 1 })[0]?.sauvageId === x.id)) bosquet = { chemin, buissons: [s, t] };
  }
  const coin = { x: b.x0 + 1, y: b.y1 - 1 };
  const rendu = m.rendreTerrain(etat, peindre(m, etat, [coin]));
  if (!bosquet || !route || !rendu.ok || !m.lieuxDecouverts(etat).length) return null;
  return { graine, boite: b, ...bosquet, ...lieux, route, coin };
}

/** Une vraie partie sur la carte : créer, agrandir, débroussailler, bâtir, tracer un chemin, rendre du terrain, recharger. */
async function pays(vue) {
  const ou = await reperer();
  const ordi = vue === 'ordinateur';
  const contexte = await navigateur.newContext(ordi ? { viewport: { width: 1366, height: 768 }, locale: 'fr-FR' } : { viewport: VUES[vue], deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR' });
  const page = await contexte.newPage();
  derniere = page;
  page.on('console', (m) => m.type() === 'error' && erreurs.push(`pays ${vue} : ${m.text()}`));
  page.on('pageerror', (e) => erreurs.push(`pays ${vue} : ${e.stack}`));
  const cdp = await contexte.newCDPSession(page);
  const lire = (f, a) => page.evaluate(f, a);
  const attendre = (ms) => page.waitForTimeout(ms);
  let n = 0;
  const photo = async (nom) => {
    if (await lire(() => !!window.jeu?.moteur)) await page.waitForFunction(() => window.jeu.moteur.pret(), null, { timeout: 9000 }).catch(() => remarques.add(`Le moteur ne se dit jamais prêt (pays ${vue}, ${nom})`));
    await attendre(700);
    if (await lire(() => !!window.jeu?.moteur)) erreurs.push(...(await controlerPlace({ lire }, `pays ${vue}, ${nom}`)));
    await page.screenshot({ path: join(sortie, `carte-${vue}-${String(++n).padStart(2, '0')}-${nom}.png`) });
  };
  const main = mainDe({ lire, attendre: (ms) => page.waitForTimeout(ms), toucher: async (p) => { await (ordi ? page.mouse.click(p.x, p.y) : page.touchscreen.tap(p.x, p.y)); await page.waitForTimeout(350); } });
  const bouton = async (texte, dans) => {
    if (dans === '.outils' && PRINCIPAUX.includes(texte)) await main.barre();
    const b = page.locator(`${dans} button:visible`).filter({ hasText: new RegExp(`^\\s*${texte}\\s*$`) }).first();
    await b.scrollIntoViewIfNeeded();
    await page.waitForTimeout(150);
    await (ordi ? b.click() : b.tap());
    await page.waitForTimeout(300);
  };
  const m = (p) => lire((q) => window.jeu.session.camera.versEcran(q), p);
  const glisser = async (de, a) => {
    const [p, q] = [await m(de), await m(a)];
    const pas = 14;
    const en = (k) => ({ x: p.x + ((q.x - p.x) * k) / pas, y: p.y + ((q.y - p.y) * k) / pas });
    if (ordi) {
      await page.mouse.move(p.x, p.y);
      await page.mouse.down();
      for (let k = 1; k <= pas; k++) await page.mouse.move(en(k).x, en(k).y);
      await page.mouse.up();
    } else {
      const envoyer = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((x) => ({ ...x, id: 0 })) });
      await envoyer('touchStart', [p]);
      for (let k = 1; k <= pas; k++) { await envoyer('touchMove', [en(k)]); await attendre(12); }
      await envoyer('touchEnd', []);
    }
    await attendre(300);
  };
  const toucher = async (p) => { const e = await m(p); await (ordi ? page.mouse.click(e.x, e.y) : page.touchscreen.tap(e.x, e.y)); await attendre(450); };
  const etat = () => lire(() => window.jeu.session.partie.etat);
  const surface = async () => (await etat()).carte.possede.lignes.reduce((t, l) => { for (let i = 0; i < l.length; i += 2) t += l[i + 1] - l[i]; return t; }, 0);
  const cadrer = async (b, marge = 3) => { await lire(([c, k]) => window.jeu.session.camera.recadrer(c, { marge: k, anime: false }), [b, marge]); await attendre(150); };

  /** La grande carte s'ouvre par la petite, ronde, au coin de l'écran. */
  const ouvrirPays = async () => { const c = page.locator('.petite-carte'); await (ordi ? c.click() : c.tap()); await attendre(400); };
  await page.goto(`${adresse}#graine=${ou.graine}`);
  await page.waitForSelector('.accueil[data-lu="oui"]');
  await photo('accueil');
  await entrer(page, 'Nouveau pays');
  await attendre(300);
  await photo('tailles');
  const creer = async (nom) => {
    verifier(await page.locator('.creer').isDisabled() && (await page.locator('#nom-pays').inputValue()) === '', 'sans nom, rien ne se crée');
    await page.locator('#nom-pays').fill(nom);
    await page.locator('.entree').filter({ hasText: 'Petit pays' }).click();
    await creerPays(page);
    await page.waitForFunction(() => window.jeu?.moteur, null, { timeout: 60000 });
  };
  await creer('Terre de Hautbois');
  await photo('arrivee');
  verifier((await surface()) === 1600, 'un terrain de 40 × 40 m');
  verifier(await terrainChezSoi(lire), 'le terrain de départ est visible en entier');

  // Un grand bon de terrain, pour ne pas compter ses pièces.
  await lire(() => { const { partie } = window.jeu.session; const e = partie.etat; partie.vivre({ ...e, simulation: { ...e.simulation, terrainOffert: 5000 } }); });
  // Agrandir : peindre, gommer, annuler un trait, valider, annuler, refaire.
  const agrandir = async () => { await main.laCase('zones', 'Mon terrain'); await main.clic('.ligne-k', 'Agrandir'); await main.clic('.fort-k'); };
  await agrandir();
  for (let k = 0; k < 4 && (await lire(() => window.jeu.session.pinceau.largeur)) !== 7; k++) await main.clic('.outils button[data-commande="largeur"]');
  const b7 = await lire(() => window.jeu.session.pinceau.largeur);
  verifier(b7 === 7, 'pinceau de 7 m');
  await cadrer({ x0: ou.boite.x0 - 10, y0: ou.boite.y0 - 10, x1: ou.boite.x1 + 10, y1: ou.boite.y1 + 10 }, 0);
  for (const [de, a] of ou.traits) await glisser(de, a);
  verifier((await lire(() => window.jeu.session.pinceau.apercu.acceptees.length)) > 100, 'une bande peinte');
  verifier(/avec ton bon, il en reste/i.test(await page.locator('.consigne').innerText()), 'le bon du seigneur paie, et il en reste');
  await photo('peindre');
  const peintes = await lire(() => window.jeu.session.pinceau.apercu.acceptees.length);
  await bouton('Annuler', '.haut');
  verifier((await lire(() => window.jeu.session.pinceau.apercu.acceptees.length)) < peintes, 'Annuler reprend le dernier trait');
  await glisser(...ou.traits.at(-1));
  await main.finir();
  verifier(await lire(() => window.jeu.session.tiroir === 'construire' && window.jeu.session.construire.section === 'zones'), 'acheté : on revient à Zones');
  const grande = await surface();
  verifier(grande > 1700, 'le terrain a grandi');
  await bouton('Annuler', '.haut');
  verifier((await surface()) === 1600, 'agrandissement annulé d’un seul pas');
  await bouton('Refaire', '.haut');
  verifier((await surface()) === grande, 'agrandissement refait');

  await agrandir();
  for (const [de, a] of ou.chemin) {
    await cadrer({ x0: Math.min(de.x, a.x) - 6, y0: Math.min(de.y, a.y) - 6, x1: Math.max(de.x, a.x) + 6, y1: Math.max(de.y, a.y) + 6 }, 0);
    await glisser(de, a);
  }
  await main.finir();
  verifier((await surface()) > grande, 'un deuxième agrandissement');

  // Débroussailler : un buisson d'un toucher, l'autre au pinceau.
  await bouton('Regarder', '.outils');
  await bouton('Agir', '.outils');
  const [premier, ...autres] = ou.buissons;
  await cadrer({ x0: premier.x - 5, y0: premier.y - 5, x1: premier.x + 5, y1: premier.y + 5 });
  await lire((p) => { const { session: s } = window.jeu; s.derouler(s.camera.versEcran(p)); s.roulette.viserId('debroussailler'); }, premier);
  verifier((await lire(() => window.jeu.session.recolte.ouverte?.sauvageId)) === premier.id, 'le buisson tenu ouvre sa barre roulante');
  await photo('buisson');
  await page.locator('.cran.vise').click();
  await page.waitForTimeout(300);
  const demandes = async () => (await etat()).simulation.taches.map((x) => x.sauvageId);
  verifier((await demandes()).includes(premier.id), 'il ira le couper');
  if (autres.length) {
    await main.laCase('terrain', 'Défricher');
    await main.clic('.fort-k');
    const [a] = autres;
    await cadrer({ x0: a.x - 9, y0: a.y - 9, x1: a.x + 9, y1: a.y + 9 });
    await glisser({ x: a.x - 3, y: a.y }, { x: a.x + 3, y: a.y });
    await photo('serpe');
    await main.finir();
    verifier((await demandes()).includes(a.id), 'un buisson désigné au pinceau');
  }
  // Le personnage les coupe l'un après l'autre.
  verifier(await passer(page, 96, () => !window.jeu.session.partie.etat.simulation.taches.length), 'les buissons désignés sont faits');
  verifier((await etat()).carte.sauvages.some((x) => x.id === premier.id), 'les buissons sont coupés');
  await bouton('Regarder', '.outils');

  // Une pièce sur le terrain gagné, puis un chemin.
  await main.section('maison');
  const [p, q] = ou.piece;
  await cadrer({ x0: p.x - 4, y0: p.y - 4, x1: q.x + 4, y1: q.y + 4 });
  await main.matiere('Mur');
  await main.clic('.fort-k');
  await cadrer({ x0: p.x - 4, y0: p.y - 4, x1: q.x + 4, y1: q.y + 4 });
  for (const [x, y] of [[p.x, p.y], [q.x, p.y], [q.x, q.y], [p.x, q.y], [p.x, p.y]]) await toucher({ x, y });
  verifier((await etat()).maisons.length === 1, 'une pièce sur le terrain agrandi');
  await photo('piece');
  if (await page.locator('.outils button', { hasText: 'Plus tard' }).count()) await bouton('Plus tard', '.outils');
  await main.finir();
  await main.modele('Terre battue');
  await cadrer({ x0: ou.route[0].x - 3, y0: ou.route[0].y - 6, x1: ou.route[1].x + 3, y1: ou.route[1].y + 6 });
  for (const x of ou.route) await toucher(x);
  verifier((await etat()).dallages?.length === 1, 'un chemin');
  await main.finir();
  await main.finir();
  await photo('chemin');

  // Rendre un coin, d'un toucher.
  await main.laCase('zones', 'Mon terrain');
  await main.clic('.ligne-k', 'Rendre');
  await main.clic('.fort-k');
  await cadrer({ x0: ou.coin.x - 6, y0: ou.coin.y - 6, x1: ou.coin.x + 6, y1: ou.coin.y + 6 });
  const avant = await surface();
  await toucher(ou.coin);
  await photo('rendre');
  await main.finir();
  verifier((await surface()) < avant, 'du terrain rendu');

  // Se repérer.
  await bouton('Regarder', '.outils');
  await ouvrirPays();
  await attendre(400);
  await photo('mini-carte');
  const r = await page.locator('.pays').boundingBox();
  const cx = await lire(() => window.jeu.session.camera.vue.cx);
  await (ordi ? page.mouse.click(r.x + r.width * 0.7, r.y + r.height * 0.6) : page.touchscreen.tap(r.x + r.width * 0.7, r.y + r.height * 0.6));
  await attendre(1500);
  verifier(Math.abs((await lire(() => window.jeu.session.camera.vue.cx)) - cx) > 10, 'la mini-carte emmène ailleurs');
  verifier((await page.locator('.ligne-lieu').count()) > 0, 'les lieux trouvés se lisent');
  if (await lire(() => window.jeu.session.tiroir)) await page.locator('.tiroir .fermer').click();
  await photo('ailleurs');
  await ouvrirPays();
  await bouton('Maison', '.tiroir');
  if (await lire(() => window.jeu.session.tiroir)) await page.locator('.tiroir .fermer').click();
  await attendre(1500);
  verifier(await terrainChezSoi(lire), 'Maison ramène chez soi');
  await bouton('Menu', '.outils');
  await photo('menu');
  await lire(() => window.jeu.session.ouvrir(null));
  await lire(() => window.jeu.session.camera.zoomer({ x: 200, y: 300 }, 0.01));
  await photo('de-loin');

  const memoire = async () => { const e = await etat(); return JSON.stringify([e.carte.possede.lignes, e.carte.sauvages, e.maisons[0].pieces.length, e.traces.length]); };
  const quand = await memoire();
  await page.reload();
  await page.waitForSelector('.accueil[data-lu="oui"]');
  await photo('reprendre');
  await entrer(page, 'Reprendre');
  verifier((await memoire()) === quand, 'tout revient après rechargement');

  // Un deuxième pays, puis de l'un à l'autre.
  const changer = async () => { await bouton('Menu', '.outils'); await bouton('Changer', '.tiroir'); await page.waitForSelector('.accueil[data-lu="oui"]'); };
  const noms = () => page.locator('.pays-garde b').evaluateAll((l) => l.map((b) => b.firstChild.textContent));
  await changer();
  const [premierNom] = await noms();
  await page.locator('.entree').filter({ has: page.locator('b', { hasText: 'Nouveau pays' }) }).click();
  await creer('Pays de Brume');
  verifier((await surface()) === 1600, 'le deuxième pays est neuf');
  await changer();
  verifier((await noms()).join() === `Pays de Brume,${premierNom}`, `deux pays, le dernier joué d’abord (${await noms()})`);
  await photo('mes-pays');
  await page.locator('.pays-garde').nth(1).locator('.entree').click();
  await page.waitForFunction(() => window.jeu?.moteur, null, { timeout: 60000 });
  verifier((await memoire()) === quand, 'le premier pays est resté comme on l’a laissé');
  await changer();
  // Renommer, copier, supprimer.
  const gerer = async (nom, quoi) => {
    await page.locator('.pays-garde').filter({ has: page.locator('b', { hasText: nom }) }).first().locator('.options').click();
    await page.locator('.dialogue button', { hasText: quoi }).click();
  };
  await gerer('Pays de Brume', 'Renommer');
  await photo('renommer');
  await page.locator('.dialogue input').fill('Val Perdu');
  await page.locator('.dialogue .principal').click();
  await attendre(400);
  verifier((await noms()).includes('Val Perdu'), 'un pays renommé');
  await gerer('Val Perdu', 'Faire une copie');
  await attendre(500);
  verifier((await noms()).includes('Val Perdu (copie)'), `un pays copié (${await noms()})`);
  await gerer('Val Perdu', 'Supprimer');
  await photo('supprimer');
  await page.locator('.dialogue .principal').click();
  await attendre(500);
  verifier((await noms()).length === 2, 'un pays supprimé');
  const restent = (await noms()).join();
  await page.reload();
  await page.waitForSelector('.accueil[data-lu="oui"]');
  verifier((await noms()).join() === restent, 'la liste revient après rechargement');
  await entrer(page, 'Atelier');
  verifier(!(await etat()).carte, 'l’Atelier, à part');
  // Le retour du téléphone recule d'un cran au lieu de quitter le jeu.
  await main.section('ateliers');
  await attendre(200);
  await page.evaluate(() => history.back());
  await attendre(300);
  verifier(await lire(() => window.jeu.session.outil === 'regarder'), 'le retour du téléphone referme le tiroir et ramène à la barre principale');
  await photo('atelier');
  await contexte.close();
  console.log(`Partie sur la carte jouée et retrouvée (${vue}).`);
}

/** Chaque barre, sur de grands écrans, au zoom du navigateur (90 à 150 %), en fenêtre étroite et page grossie : aucun bouton ne sort de la fenêtre. */
async function dispositions() {
  const contexte = await navigateur.newContext({ viewport: { width: 1880, height: 1010 }, locale: 'fr-FR' });
  const page = await contexte.newPage();
  derniere = page;
  page.on('pageerror', (e) => erreurs.push(`dispositions : ${e.stack}`));
  await page.goto(`${adresse}#graine=3`);
  await entrer(page, 'Nouveau pays');
  await page.locator('#nom-pays').fill('Grand écran');
  await page.locator('.entree').filter({ hasText: 'Petit pays' }).click();
  await creerPays(page);
  await page.waitForFunction(() => window.jeu?.moteur, null, { timeout: 60000 });
  await page.mouse.move(500, 500);
  await page.mouse.move(540, 540, { steps: 3 });
  await page.evaluate(() => { const { session: s } = window.jeu; const { cx, cy } = s.camera.vue; const c = s.partie.etat.simulation.caravane; const k = c.x > cx - 3 ? -9 : 9; const e = (x, y) => s.camera.versEcran({ x: cx + k + x, y: cy + 9 + y }); s.changerOnglet('batir'); s.prendreMur(); for (const [x, y] of [[-6, -5], [1, -5], [1, 1], [-6, 1], [-6, -5]]) s.toucher(e(x, y), { double: false }); s.partie.confirmer(); s.prendre(null); s.changerOnglet('meubler'); s.prendre({ genre: 'meuble', type: 'armoire', modele: 0, fixe: true }); s.toucher(e(-3, -2), { double: false }); s.prendre(null); });
  verifier(await page.evaluate(() => window.jeu.session.partie.etat.maisons.length === 1 && window.jeu.session.partie.etat.meubles.length === 1), 'une maison et un meuble');
  const barres = {
    principale: (s) => s.changerOutil('regarder'),
    construire: (s) => s.ouvrirConstruire('maison'),
    liste: (s) => s.ouvrirCase(s.construire.sections().find((x) => x.id === 'maison').cases[1]),
    pinceau: (s) => { s.prendreTerre('agrandir'); const { cx, cy } = s.camera.vue; s.toucher(s.camera.versEcran({ x: cx + 22, y: cy }), { double: false }); },
    maison: (s) => { s.changerOutil('regarder'); s.changerOnglet('batir'); s.passerEnMaison(); s.selection.choisir({ genre: 'maison', maisonId: s.partie.etat.maisons[0].id }); },
    piece: (s) => { s.changerOnglet('batir'); s.selection.choisir({ genre: 'piece', maisonId: s.partie.etat.maisons[0].id, pieceId: s.partie.etat.maisons[0].pieces[0].id }); },
    meuble: (s) => { s.changerOnglet('meubler'); s.ouvrir(null); s.selection.choisir({ genre: 'meuble', meubleId: s.partie.etat.meubles[0].id }); },
    main: (s) => { s.changerOnglet('meubler'); s.ouvrir(null); s.prendre({ genre: 'meuble', type: 'armoire', modele: 0 }); },
    tiroir: (s) => s.ouvrirConstruire('dormir'),
  };
  const controler = async (ou) => {
    for (const [nom, faire] of Object.entries(barres)) {
      await page.evaluate(`(${faire})(window.jeu.session); window.jeu.session.version++`);
      await attendreMs(page, 200);
      // Le tiroir a fini de glisser, même si la machine est lente.
      await page.evaluate(() => Promise.all(document.querySelector('.bas').getAnimations({ subtree: true }).map((x) => x.finished.catch(() => {}))));
      const fautes = await page.evaluate(() => {
        const v = window.visualViewport;
        const [g, h, d, b] = [v.offsetLeft - 1, v.offsetTop - 1, v.offsetLeft + v.width + 1, v.offsetTop + v.height + 1];
        const visibles = [...document.querySelectorAll('.haut > button, .outils button, .tete button, .loupe-k, .sections-k, .sections-k button, .place-k, .case-k, .pied-k button, .case-m, .rond-k')].filter((x) => x.offsetParent)
          // Sections et cases se font défiler : leur rangée est dans la fenêtre, et ce qui en dépasse attend qu'on la glisse.
          .filter((x) => { const c = x.closest('.sections-k, .cases-k'); if (!c || c === x) return true; const [r, q] = [x.getBoundingClientRect(), c.getBoundingClientRect()]; return r.left >= q.left - 1 && r.right <= q.right + 1 && r.bottom <= q.bottom + 1; });
        const sorties = visibles.flatMap((x) => (x.matches('.sections-k, .place-k') ? [x] : [x, ...x.children])).filter((x) => { const r = x.getBoundingClientRect(); return r.width && (r.left < g || r.top < h || r.right > d || r.bottom > b); });
        const larges = visibles.filter((x) => !x.matches('.sections-k, .place-k') && x.scrollWidth > x.clientWidth + 1);
        return visibles.length ? [...sorties, ...larges].map((x) => x.textContent.trim() || x.tagName) : ['aucun bouton'];
      });
      if (fautes.length) erreurs.push(`${ou}, barre ${nom} : hors de la fenêtre, ${[...new Set(fautes)].join(', ')}`);
    }
  };
  /** Un pays assez grand à l'écran va jusqu'aux barres, même poussé dans un coin : pas de bande vide. */
  const sansBande = async (ou) => {
    await page.evaluate(() => window.jeu.session.changerOutil('regarder'));
    await attendreMs(page, 500);
    const vides = await page.evaluate(() => {
      const { session: s } = window.jeu;
      const { camera: c } = s;
      const { largeur, hauteur } = s.partie.etat.terrain;
      const res = [];
      const barre = document.querySelector('.outils[data-etage]').getBoundingClientRect();
      const paysage = innerWidth > innerHeight;
      // Sur ordinateur, la colonne est posée sur la carte : le pays va jusqu'au bord de l'écran.
      const [droite, bas] = s.bureau ? [innerWidth, innerHeight] : paysage ? [barre.left, innerHeight] : [innerWidth, barre.top];
      for (const [dx, dy] of [[0, 0], [-1e5, 0], [0, -1e5], [1e5, 0], [0, 1e5]]) {
        c.deplacer(dx, dy);
        const [a, b] = [c.versEcran({ x: 0, y: 0 }), c.versEcran({ x: largeur, y: hauteur })];
        if (b.x - a.x >= droite && (a.x > 1 || b.x < droite - 1)) res.push(`de côté, ${Math.round(a.x)} à ${Math.round(b.x)} pour ${Math.round(droite)}`);
        if (b.y - a.y >= bas && b.y < bas - 1) res.push(`en bas, ${Math.round(b.y)} pour ${Math.round(bas)}`);
      }
      const r = document.querySelector('.scene').getBoundingClientRect();
      if (Math.abs(r.width - innerWidth) > 1 || Math.abs(r.height - innerHeight) > 1) res.push('le canevas ne remplit pas la fenêtre');
      c.recadrerTerrain(false);
      return res;
    });
    if (vides.length) erreurs.push(`${ou} : bande vide au bord du pays, ${vides.join(' ; ')}`);
  };
  let n = 0;
  const tailles = [[1366, 768], [1880, 1010], [1920, 1080], [2560, 1440]].flatMap(([l, h]) => [0.9, 1, 1.1, 1.25, 1.5].map((z) => [Math.round(l / z), Math.round(h / z), `${l} × ${h} à ${Math.round(z * 100)} %`]));
  for (const [l, h, nom] of [...tailles, [900, 1000, 'fenêtre étroite'], [420, 900, 'fenêtre très étroite'], [900, 480, 'fenêtre basse'], [844, 390, 'téléphone couché']]) {
    await page.setViewportSize({ width: l, height: h });
    await controler(nom);
    await sansBande(nom);
    n++;
  }
  // Un panneau latéral du navigateur s'ouvre et se ferme : la page rétrécit et s'élargit sans se recharger.
  await page.evaluate(`(${barres.meuble})(window.jeu.session)`);
  for (let i = 0; i < 4; i++) for (const l of [1920, 1560]) {
    await page.setViewportSize({ width: l, height: 1010 });
    await attendreMs(page, 180);
    // Une machine chargée redessine un peu plus tard.
    await page.waitForFunction((x) => Math.abs(document.querySelector('.scene').getBoundingClientRect().width - x) < 2, l, { timeout: 5000 }).catch(() => {});
    const [droite, haut, canevas] = await page.evaluate(() => [document.querySelector('.modes').getBoundingClientRect().right + 10, document.querySelector('.haut > button:last-child').getBoundingClientRect().right - innerWidth, document.querySelector('.scene').getBoundingClientRect().width]);
    verifier(Math.abs(droite - l) < 1 && haut <= 0 && Math.abs(canevas - l) < 2, `panneau latéral, page de ${l} px : la barre suit le bord (${droite}, ${haut}, ${canevas})`);
  }
  await page.setViewportSize({ width: 1560, height: 1010 });
  await controler('panneau latéral ouvert');
  await page.setViewportSize({ width: 1920, height: 1010 });
  await controler('panneau latéral refermé');
  // Page grossie d'un pincement : bloqué sur le jeu, et bien logé si elle l'était déjà.
  await page.setViewportSize({ width: 1880, height: 1010 });
  await page.evaluate(`(${barres.meuble})(window.jeu.session)`);
  await attendreMs(page, 200);
  const cdp = await contexte.newCDPSession(page);
  await cdp.send('Input.synthesizePinchGesture', { x: 1830, y: 700, scaleFactor: 1.4, gestureSourceType: 'mouse' });
  verifier((await page.evaluate(() => window.visualViewport.scale)) < 1.01, 'pincer sur la barre ne grossit pas la page');
  await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1.3 });
  await attendreMs(page, 400);
  verifier((await page.evaluate(() => window.visualViewport.scale)) > 1.2, 'une page déjà grossie');
  await controler('page grossie à 130 %');
  await page.screenshot({ path: join(sortie, 'grand-ecran-grossi.png') });
  await contexte.close();
  console.log(`Barres dans la fenêtre : ${n + 1} dispositions, ${Object.keys(barres).length} barres chacune.`);
}
const attendreMs = (page, ms) => page.waitForTimeout(ms);

/** Le pays d'essai : on le crée, on entre dans une maison, la nuit tombe, on se promène en mesurant la fluidité. */
async function village(vue) {
  const contexte = await navigateur.newContext({ viewport: VUES[vue], deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR' });
  const page = await contexte.newPage();
  derniere = page;
  page.on('console', (m) => m.type() === 'error' && erreurs.push(`village ${vue} : ${m.text()}`));
  page.on('pageerror', (e) => erreurs.push(`village ${vue} : ${e.stack}`));
  await page.goto(`${adresse}#essai`);
  await entrer(page, 'Nouveau pays');
  const debut = Date.now();
  await page.locator('.entree').filter({ hasText: 'Pays d’essai' }).click();
  await page.waitForFunction(() => window.jeu?.moteur, null, { timeout: 90000 });
  console.log(`Village bâti et ouvert en ${Date.now() - debut} ms (${vue}).`);
  const t = telephone(page, await contexte.newCDPSession(page));
  let n = 0;
  const photo = async (nom) => {
    await page.waitForFunction(() => window.jeu.moteur.pret(), null, { timeout: 20000 }).catch(() => remarques.add(`Le moteur ne se dit jamais prêt (village ${vue}, ${nom})`));
    await t.attendre(700);
    erreurs.push(...(await controlerPlace(t, `village ${vue}, ${nom}`)));
    await page.screenshot({ path: join(sortie, `village-${vue}-${String(++n).padStart(2, '0')}-${nom}.png`) });
  };
  verifier((await t.etat()).maisons.length === 15, 'quinze bâtiments');
  await photo('arrivee');
  // Un toit qui tarde : sur un appareil lent, le contour de la maison pulse jusqu'à l'ouverture.
  const lent = await contexte.newCDPSession(page);
  await lent.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  await t.lire(() => {
    const { session: s } = window.jeu;
    window.pouls = [];
    const suivre = s.attente.suivre.bind(s.attente);
    s.attente.suivre = (ids, x) => { suivre(ids, x); window.pouls.push([ids.length, s.attente.pouls(x).length]); };
    const m = s.partie.etat.maisons[7];
    s.camera.recadrer({ x0: m.x - 5, y0: m.y - 5, x1: m.x + 16, y1: m.y + 16 }, { anime: false });
    s.basculerToitDe(m.id);
  });
  const vu = await page.waitForFunction(() => window.pouls.some(([, n]) => n), null, { timeout: 6000, polling: 30 }).catch(() => null);
  if (vu) await page.screenshot({ path: join(sortie, `village-${vue}-toit-qui-tarde.png`) });
  else remarques.add(`Village ${vue} : le toit s’est ouvert trop vite pour voir le contour.`);
  await lent.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await page.waitForFunction(() => window.pouls.at(-1)[0] === 0, null, { timeout: 20000 });
  verifier(await t.lire(() => { const { session: s } = window.jeu; const [id] = s.toits; const ok = s.attente.pouls(1e12).length === 0; s.basculerToitDe(id); return ok; }), 'le contour s’arrête quand le toit s’ouvre');

  // Une riche demeure, toit ouvert.
  const la = await t.lire(() => { const { session: s } = window.jeu; const m = s.partie.etat.maisons.find((x) => x.toit === 'toit_dore'); s.camera.recadrer({ x0: m.x - 2, y0: m.y - 2, x1: m.x + 13, y1: m.y + 13 }, { anime: false }); return { x: m.x + 5, y: m.y + 5 }; });
  await t.toucher(await t.m(la.x, la.y));
  verifier((await t.lire(() => window.jeu.session.toitsOuverts().length)) === 1, 'un toit ouvert');
  await photo('demeure');
  await t.lire(() => window.jeu.session.partie.reglerHeure(22.5));
  await photo('nuit');
  await t.bouton('Regarder', '.outils');
  const c = vue === 'portrait' ? { x: 195, y: 400 } : { x: 330, y: 200 };
  await t.lire(() => window.jeu.session.camera.zoomer({ x: 200, y: 200 }, 0.45));
  for (let i = 0; i < 6; i++) await t.glisser([c, { x: c.x + (i % 2 ? 130 : -130), y: c.y + (i < 3 ? 70 : -70) }]);
  await page.locator('.fluidite').click();
  await t.attendre(400);
  const mesure = (await page.locator('.fluidite').innerText()).replace(/\s+/g, ' ');
  verifier(/\d+ i\/s .*pire \d+ ms/.test(mesure), `la fluidité se lit (${mesure})`);
  console.log(`Fluidité du village (${vue}, ordinateur d’essai) : ${mesure.replace(/\n/g, ' ')}`);
  const part = await t.lire(() => window.jeu.boucle?.cout());
  if (part) console.log(`Dont l’interface : ${part.moyen.toFixed(2)} ms par image, ${part.pire.toFixed(1)} au pire.`);
  await photo('promenade');
  await contexte.close();
}

const terrainChezSoi = (lire) => lire(() => {
  const { camera: c, partie } = window.jeu.session;
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  partie.etat.carte.possede.lignes.forEach((l, y) => { if (l.length) [x0, y0, x1, y1] = [Math.min(x0, l[0]), Math.min(y0, y), Math.max(x1, l.at(-1)), y + 1]; });
  const [z, a, b] = [c.zone, c.versEcran({ x: x0, y: y0 }), c.versEcran({ x: x1, y: y1 })];
  // Un grand domaine peut passer un peu derrière les boutons du haut, qui flottent sur la carte.
  return a.x > z.x0 - 1 && a.y > 10 && b.x < z.x1 + 1 && b.y < z.y1 + 1 && Math.max((b.x - a.x) / (z.x1 - z.x0), (b.y - a.y) / (z.y1 - z.y0)) > 0.7;
});

/** Un objet de chaque nouvelle famille : posé, annulé, refait, retrouvé après rechargement. */
async function familles(vue) {
  const ordi = vue === 'ordinateur';
  const contexte = await navigateur.newContext(ordi ? { viewport: { width: 1366, height: 768 }, locale: 'fr-FR' } : { viewport: VUES[vue], deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR' });
  const page = await contexte.newPage();
  derniere = page;
  page.on('console', (m) => m.type() === 'error' && erreurs.push(`familles ${vue} : ${m.text()}`));
  page.on('pageerror', (e) => erreurs.push(`familles ${vue} : ${e.stack}`));
  await page.goto(adresse);
  await entrer(page);
  const prete = async () => {
    await page.waitForFunction(() => window.jeu?.moteur, null, { timeout: 60000 });
    await page.waitForFunction(() => window.jeu.moteur.pret(), null, { timeout: 9000 }).catch(() => {});
    await page.waitForTimeout(900);
  };
  await prete();
  const lire = (f, a) => page.evaluate(f, a);
  const toucher = async (p) => {
    await (ordi ? page.mouse.click(p.x, p.y) : page.touchscreen.tap(p.x, p.y));
    await page.waitForTimeout(380);
  };
  const m = (x, y) => lire(([a, b]) => window.jeu.session.camera.versEcran({ x: a, y: b }), [x, y]);
  const main = mainDe({ lire, attendre: (ms) => page.waitForTimeout(ms), toucher: async (p) => { await (ordi ? page.mouse.click(p.x, p.y) : page.touchscreen.tap(p.x, p.y)); await page.waitForTimeout(350); } });
  const bouton = async (texte, dans) => {
    if (dans === '.outils' && PRINCIPAUX.includes(texte)) await main.barre();
    const b = page.locator(`${dans} button:visible`).filter({ hasText: new RegExp(`^\\s*${texte}\\s*$`) }).first();
    await b.scrollIntoViewIfNeeded();
    await page.waitForTimeout(150);
    await (ordi ? b.click() : b.tap());
    await page.waitForTimeout(300);
  };
  const cadrer = () => lire(() => window.jeu.session.camera.recadrerTerrain(false));
  const etat = () => lire(() => window.jeu.session.partie.etat);
  const contenu = async () => { const e = await etat(); return JSON.stringify([e.maisons[0]?.pieces.map((p) => p.sol), e.meubles.map((x) => [x.type, x.modele]), e.exterieurs.map((x) => [x.type, x.modele])]); };
  // La pièce se trace par la session : ce passage éprouve les tiroirs, pas le tracé.
  await cadrer();
  await lire(() => { const { session: s } = window.jeu; s.changerOutil('batir'); const p = (x, y) => s.camera.versEcran({ x, y }); s.prendreMur(); for (const [x, y] of [[5, 3], [13, 3], [13, 10], [5, 10], [5, 3]]) s.toucher(p(x, y), { double: false }); s.partie.confirmer(); s.prendre(null); const [k] = s.partie.etat.maisons; s.selection.choisir({ genre: 'piece', maisonId: k.id, pieceId: k.pieces[0].id }); });
  verifier((await etat()).maisons.length === 1, 'une pièce');
  await main.agir('Sol');
  await main.modele('Marbre de couleurs');
  verifier((await etat()).maisons[0].pieces[0].sol === 'marbre_couleurs', 'un sol neuf');
  await page.waitForTimeout(700);
  await page.screenshot({ path: join(sortie, `familles-${vue}-sol.png`) });
  const poser = async (outil, nom, type, x, y) => {
    await main.modele(nom);
    await cadrer();
    await toucher(await m(x, y));
    await main.apresCarte();
    const liste = outil === 'meubler' ? 'meubles' : 'exterieurs';
    const la = async () => (await etat())[liste].some((o) => o.type === type);
    verifier(await la(), `${nom} posé (${vue})`);
    await bouton('Annuler', '.haut');
    verifier(!(await la()), `${nom} annulé (${vue})`);
    await bouton('Refaire', '.haut');
    verifier(await la(), `${nom} refait (${vue})`);
    await main.finir();
  };
  await poser('meubler', 'Peau de bête', 'peau_bete', 9, 6.5);
  await poser('meubler', 'Trophée de chasse', 'trophee_chasse', 9, 3.6);
  await poser('meubler', 'Harpe de cour', 'harpe', 11.6, 5.2);
  await poser('meubler', 'Chat', 'chat', 9.2, 6.6);
  await page.screenshot({ path: join(sortie, `familles-${vue}-decor.png`) });
  await poser('jardin', 'Grande serre', 'grande_serre', 15.8, 12.6);
  await poser('jardin', 'Ruche de paille', 'ruche_paille', 3, 5);
  await poser('jardin', 'Grenier sur pilotis', 'grenier_pilotis', 4.2, 12.6);
  await page.screenshot({ path: join(sortie, `familles-${vue}-reserves.png`) });
  await poser('jardin', 'Meule de foin', 'meule_foin', 8.6, 12.8);
  await lire(() => { const { session: s } = window.jeu; s.changerOutil('regarder'); s.basculerToitDe(s.partie.etat.maisons[0].id); });
  await cadrer();
  await prete();
  await page.screenshot({ path: join(sortie, `familles-${vue}-tout.png`) });
  const avant = await contenu();
  await page.waitForTimeout(2300);
  await page.reload();
  await entrer(page);
  await prete();
  verifier((await contenu()) === avant, `tout revient après rechargement (${vue})`);
  const dessins = await lire(() => window.jeu.moteur.diagnostic().erreurs);
  if (dessins.length) erreurs.push(`familles ${vue}, dessins ratés : ${dessins.join(' ; ')}`);
  await contexte.close();
  console.log(`Nouvelles familles posées, annulées, refaites et retrouvées (${vue}).`);
}

/** L'outil Mur de bout en bout : un L, la porte proposée, une cloison, un muret, des murs libres ; au doigt puis à la souris. */
async function murs(vue) {
  const ordi = vue === 'ordinateur';
  const contexte = await navigateur.newContext(ordi ? { viewport: { width: 1366, height: 768 }, locale: 'fr-FR' } : { viewport: VUES[vue], deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR' });
  const page = await contexte.newPage();
  derniere = page;
  page.on('console', (m) => m.type() === 'error' && erreurs.push(`murs ${vue} : ${m.text()}`));
  page.on('pageerror', (e) => erreurs.push(`murs ${vue} : ${e.stack}`));
  await page.goto(adresse);
  await entrer(page);
  const t = telephone(page, await contexte.newCDPSession(page));
  const { m, lire, etat, attendre } = t;
  if (ordi) {
    t.poser = async (p) => { await page.mouse.move(p.x, p.y, { steps: 4 }); await page.mouse.click(p.x, p.y); await attendre(380); };
    await page.mouse.move(500, 400);
    await page.mouse.move(540, 440, { steps: 3 });
  }
  let n = 0;
  const photo = async (nom, net = true) => {
    if (net) await t.net(`murs ${vue}, ${nom}`);
    await attendre(net ? 600 : 80);
    erreurs.push(...(await controlerPlace(t, `murs ${vue}, ${nom}`)));
    await page.screenshot({ path: join(sortie, `murs-${vue}-${String(++n).padStart(2, '0')}-${nom}.png`) });
  };
  const toucher = async (x, y) => t.toucher(await m(x, y));
  const coins = () => lire(() => window.jeu.session.trace.coins);
  /** Vise un point sans le poser : la souris survole ; le doigt glisse, un peu plus bas que ce qu'il vise. */
  const viser = async (x, y, nom) => {
    const p = await m(x, y);
    if (ordi) {
      await page.mouse.move(p.x - 30, p.y - 20);
      await page.mouse.move(p.x, p.y, { steps: 6 });
      await attendre(120);
      await photo(nom, false);
      await page.mouse.click(p.x, p.y);
      await attendre(380);
    } else await t.glisser([{ x: p.x - 70, y: p.y + 90 }, { x: p.x, y: p.y + 56 }], () => photo(nom, false));
  };

  await t.net();
  await t.main.section('maison');
  await photo('batir');
  await t.main.matiere('Mur');
  await photo('tiroir');
  await t.main.modele('Murs de pierre');
  await lire(() => window.jeu.session.camera.recadrer({ x0: 3, y0: 3, x1: 17, y1: 17 }, { marge: 0.5, anime: false }));

  // Un L, dont le dernier coin est visé.
  for (const [x, y] of [[4.5, 5], [12.5, 5], [12.5, 8.5], [8.5, 8.5]]) await toucher(x, y);
  verifier((await coins()) === 4 && (await etat()).enceintes.length === 1 && !(await etat()).maisons.length, 'trois murs, pas encore de maison');
  await viser(8.5, 12, 'vise');
  await toucher(4.5, 12);
  verifier((await coins()) === 6, 'six coins');
  await photo('chaine');
  await toucher(4.7, 5.2);
  let e = await etat();
  verifier(e.maisons.length === 1 && !(e.enceintes ?? []).length && e.maisons[0].salles.length === 1, 'le L se ferme : une maison d’une pièce');
  verifier((await page.locator('.outils .titre').innerText()) === 'Ajouter une porte ici ?', 'la porte est proposée');
  await photo('fermee');
  await t.bouton('Annuler', '.haut');
  verifier((await coins()) === 6 && !(await etat()).maisons.length, 'Annuler rouvre la forme, la chaîne continue');
  await t.bouton('Refaire', '.haut');
  verifier((await etat()).maisons.length === 1, 'Refaire la referme');
  await t.bouton('Annuler', '.haut');
  await toucher(4.5, 5);
  await t.bouton('Ajouter', '.outils');
  e = await etat();
  verifier(e.maisons[0].ouvertures.length === 1, 'la porte proposée est posée');
  await photo('porte');

  // Une cloison d'un mur à l'autre, puis sa porte.
  await toucher(8.5, 5);
  await toucher(8.5, 8.5);
  e = await etat();
  verifier(e.maisons[0].salles.length === 2 && (await coins()) === 0, 'la cloison coupe la pièce en deux');
  await photo('cloison');
  if (await page.locator('.outils button', { hasText: 'Ajouter' }).count()) await t.bouton('Ajouter', '.outils');

  // Un muret pour le jardin, puis trois murs libres.
  await t.main.finir();
  await t.main.matiere('Mur');
  await t.bouton('Muret', '.portees-k');
  await photo('tiroir-muret');
  for (const [x, y] of [[4.5, 13.5], [11, 13.5], [11, 16.5], [4.5, 16.5], [4.5, 13.5]]) await toucher(x, y);
  e = await etat();
  verifier(e.maisons.length === 1 && e.enceintes?.length === 1 && e.enceintes[0].murs.every((x) => x.genre === 'muret'), 'un enclos de murets, sans toit');
  await photo('muret');
  await t.main.finir();
  await t.main.matiere('Mur');
  await t.bouton('Mur plein', '.portees-k');
  await t.bouton('Aimant', '.reglages-k');
  for (const [x, y] of [[13, 13], [16.2, 12.4], [15.8, 15.6]]) await toucher(x, y);
  await lire(() => { window.jeu.session.aimant = true; });
  await t.main.finir();
  verifier((await etat()).enceintes.length === 2 && (await coins()) === 0, 'Terminer garde les murs libres');
  await t.main.finir();
  await photo('murs-libres');

  // Retoucher : tirer un coin libre, couper un mur, le plier.
  const glisser = async (de, a, nom) => {
    const [p, q] = [await m(...de), await m(...a)];
    if (!ordi) return t.glisser([p, q], nom && (() => photo(nom, false)));
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    await page.mouse.move(q.x, q.y, { steps: 10 });
    if (nom) await photo(nom, false);
    await page.mouse.up();
    await attendre(300);
  };
  await toucher(16.2, 12.4);
  await glisser([16.2, 12.4], [16.5, 13.02], 'coin-tire');
  verifier(await lire(() => window.jeu.session.selection.partie?.genre === 'coin'), `le coin tiré reste choisi (${await lire(() => JSON.stringify([window.jeu.session.selection.cible, window.jeu.session.selection.partie, window.jeu.session.outil, window.jeu.session.camera.vue, window.jeu.session.message]))})`);
  await toucher(8.5, 10.5);
  verifier(/^Murs de pierre\s+7\s?m$/.test((await page.locator('.tete-m p').innerText()).replace(/\s+/g, ' ')), `le mur choisi dit sa longueur (${await page.locator('.tete-m p').innerText()})`);
  await photo('mur-choisi');
  await glisser([8.5, 10.5], [9.52, 10.5], 'mur-tire');
  await photo('mur-lache');
  await t.bouton('Annuler', '.haut');

  // Une fenêtre sur le mur de gauche : elle glisse, puis s'élargit.
  await toucher(4.5, 8.5);
  await t.main.agir('Fenêtre');
  await t.main.clic('.fort-k');
  const fenetre = async () => (await etat()).maisons[0].ouvertures.find((x) => x.type === 'fenetre');
  const neuve = await fenetre();
  await glisser([4.5, 8.5], [4.6, 10.2], 'fenetre-glissee');
  const la = await fenetre();
  verifier(la.murId === neuve.murId && Math.abs(la.surMur - neuve.surMur) > 0.1, 'la fenêtre a glissé le long de son mur');
  await photo('fenetre');
  const rond = await lire(() => { const { session: s } = window.jeu; const b = s.affichage().marques.filter((x) => x.style === 'poignee').map((x) => x.points[0]); return b.sort((p, q) => q.y - p.y)[0]; });
  await glisser([rond.x, rond.y], [rond.x, rond.y + 0.4], 'fenetre-elargie');
  verifier((await fenetre()).largeur > la.largeur + 0.1, 'la fenêtre est plus large');

  // Rouvrir, puis refermer.
  await lire(() => { const { session: s } = window.jeu; s.changerOutil('meubler'); s.prendre({ genre: 'meuble', type: 'lit_bois', modele: 0 }); s.toucher(s.camera.versEcran({ x: 6.5, y: 7 }), { double: false }); s.prendre(null); s.ouvrirConstruire('maison'); });
  await toucher(8.5, 10.5);
  await t.main.agir('Démolir');
  e = await etat();
  verifier(!e.maisons.length && e.enceintes.length === 3, 'le mur supprimé ouvre toute la maison');
  await photo('rouverte');
  await t.main.matiere('Mur');
  for (const [x, y] of [[8.5, 12], [8.5, 8.5], [8.5, 8.5], [8.5, 5]]) await toucher(x, y);
  e = await etat();
  verifier(e.maisons.length === 1 && e.maisons[0].salles.length === 2, 'la maison est refermée, avec ses deux pièces');
  while (await page.locator('.outils button', { hasText: 'Plus tard' }).count()) await t.bouton('Plus tard', '.outils');
  await t.main.finir();
  await photo('refermee');

  // L'enclos d'un bloc, puis une porte ôtée.
  await toucher(7.5, 16.5);
  await t.main.agir('Portillon');
  await photo('portillons');
  await t.main.clic('.fort-k');
  verifier((await etat()).enceintes.some((x) => x.ouvertures.some((o) => o.style === 'portillon_lattes')), 'un portillon dans le muret');
  await t.main.agir('Modèle');
  await t.main.modele('Grille de fer forgé');
  verifier((await etat()).enceintes.some((x) => x.ouvertures.some((o) => o.style === 'grille_forgee')), 'une grille à sa place');
  await toucher(6, 16.5);
  await photo('mur-libre');
  await t.main.agir('Tous');
  await photo('enclos-choisi');
  await t.main.agir('Déplacer');
  await glisser([7.5, 15], [8.5, 15.6]);
  await t.main.finir();
  verifier((await etat()).enceintes.length === 2, 'l’enclos a bougé d’un bloc');

  // Une route en courbe, d'un seul glissement.
  if (!ordi) {
    await t.main.section('ateliers');
    await t.main.modele('Clôture de piquets');
    await lire(() => window.jeu.session.camera.recadrer({ x0: 3, y0: 3, x1: 17, y1: 17 }, { marge: 0.5, anime: false }));
    await attendre(150);
    const arc = [];
    for (let k = 0; k <= 8; k++) arc.push(await m(12.5 + 3 * Math.cos(Math.PI + (k * Math.PI) / 8), 12 + 2.2 * Math.sin(Math.PI + (k * Math.PI) / 8)));
    await t.glisser(arc, () => photo('courbe', false));
    verifier((await etat()).traces[0]?.trace.length > 6, 'une clôture en courbe');
    await t.main.finir();
    await t.main.finir();
  }

  // Tout revient après rechargement.
  const compter = (x) => [x.maisons[0].murs.length, x.maisons[0].ouvertures.length, x.enceintes.length].join();
  const avant = compter(await etat());
  await attendre(2300);
  await page.reload();
  await entrer(page);
  await t.net();
  verifier(compter(await etat()) === avant, 'murs, porte et enclos reviennent après rechargement');
  await photo('recharge');

  // Une maison rouverte, qu'on réaménage avant de la refermer plus petite, puis plus grande.
  await lire(() => { const { session: s } = window.jeu; s.partie.confirmer(); const { enceintes, ...e } = s.partie.etat; s.partie.valider({ ...e, maisons: [], meubles: [], exterieurs: [], traces: [] }); s.changerOutil('regarder'); s.hauteur = null; s.camera.recadrer({ x0: 2, y0: 3, x1: 18, y1: 16 }, { marge: 0.5, anime: false }); });
  await t.main.section('maison');
  await t.main.matiere('Mur');
  for (const [x, y] of [[4, 5], [11, 5], [11, 11], [4, 11], [4, 5]]) await toucher(x, y);
  await t.bouton('Ajouter', '.outils');
  await t.main.finir();
  await t.main.section('dormir');
  const meuble = async (nom, x, y) => {
    await t.main.modele(nom);
    await toucher(x, y);
    await t.main.finir();
  };
  await meuble('Lit en bois', 5.5, 7);
  await meuble('Table en bois', 9, 8);
  await meuble('Chaise', 6.5, 9.5);
  await t.main.section('ateliers');
  await t.main.modele('Panneau');
  await toucher(6, 11.75);
  await lire(() => { const { session: s } = window.jeu; s.finirEcriture(true); s.ouvrir(null); s.selection.choisir({ genre: 'exterieur', exterieurId: s.partie.etat.exterieurs[0].id }); });
  await attendre(500);
  await photo('pancarte-choisie');
  await t.main.section('maison');
  await toucher(7.5, 7);
  await photo('maison-et-pancarte');
  await toucher(11, 8);
  await t.main.agir('Démolir');
  verifier((await page.locator('.bulle').innerText()) === 'Cette maison n’est plus fermée.', 'la maison est rouverte');
  await t.main.section('dormir');
  await lire(() => window.jeu.session.camera.recadrer({ x0: 2, y0: 3, x1: 18, y1: 16 }, { marge: 0.5, anime: false }));
  await attendre(300);
  const ou = async (type) => { const x = (await etat()).meubles.find((y) => y.type === type); return [x.x, x.y, x.maisonId]; };
  await glisser([5.5, 7], [5.5, 7.8]);
  await glisser([6.5, 9.5], [14, 9.5], 'meuble-sort');
  verifier((await ou('chaise'))[0] > 13 && Math.abs((await ou('lit_bois'))[1] - 7.8) < 0.3, `les meubles se déplacent dans la maison rouverte, et en sortent (${JSON.stringify([await ou('chaise'), await ou('lit_bois')])})`);
  await photo('rouverte-reamenagee');
  await t.main.section('maison');
  await t.main.matiere('Mur');
  for (const [x, y] of [[7.6, 5], [7.6, 11]]) await toucher(x, y);
  e = await etat();
  verifier(e.maisons.length === 1 && (await page.locator('.bulle').innerText()) === 'Un meuble est maintenant dehors, à côté de la maison.', `refermée plus petite, l’avis le dit (${await page.locator('.bulle').innerText()})`);
  await photo('refermee-petite');
  await t.bouton('Annuler', '.haut');
  await t.bouton('Annuler', '.haut');
  verifier(!(await etat()).maisons.length, 'annulée');
  for (const [x, y] of [[11, 5], [15, 5], [15, 11], [11, 11]]) await toucher(x, y);
  e = await etat();
  verifier(e.maisons.length === 1 && e.meubles.every((x) => x.maisonId === e.maisons[0].id), 'refermée plus grande, tous les meubles sont dedans');
  await photo('refermee-grande');

  // L'aimant, de loin puis de près : un mur tracé à 50 cm d'un muret ne s'y colle pas ; un doigt posé presque dessus, si.
  const premierCoin = async (x, y) => { await lire(() => { const { session: s } = window.jeu; if (s.main?.genre !== 'mur') { s.prendreMur(); s.ouvrir(null); } s.trace.recommencer(s.main); }); await toucher(x, y); return lire(() => window.jeu.session.trace.chaine.points[0]); };
  await lire(() => { const { session: s } = window.jeu; s.partie.confirmer(); const { enceintes, ...e } = s.partie.etat; s.partie.valider({ ...e, maisons: [], meubles: [], exterieurs: [], traces: [] }); s.prendreMur(); s.ouvrir(null); s.hauteur = 'muret'; s.camera.recadrer({ x0: 2, y0: 3, x1: 18, y1: 16 }, { marge: 0.5, anime: false }); });
  await attendre(200);
  await toucher(5, 8);
  await toucher(15, 8);
  await t.main.finir();
  await lire(() => { const { session: s } = window.jeu; s.hauteur = null; s.camera.recadrerTerrain(false); });
  await attendre(200);
  const loin = await lire(() => window.jeu.session.camera.vue.echelle);
  for (const [x, y] of [[10, 8.5], [5, 8.5]]) { const p = await premierCoin(x, y); verifier(Math.abs(p.y - y) < 0.05, `de loin (${loin.toFixed(1)} px/m), le mur reste à 50 cm du muret (${JSON.stringify(p)})`); }
  await toucher(15, 8.5);
  await photo('aimant-de-loin');
  verifier((await etat()).enceintes.length === 2, 'deux murs parallèles, séparés');
  await lire(() => { const { session: s } = window.jeu; s.trace.terminer(); s.camera.recadrer({ x0: 9, y0: 7, x1: 13, y1: 10 }, { marge: 0, anime: false }); });
  await attendre(200);
  const pres = await premierCoin(11.2, 8 - (ordi ? 8 : 15) / (await lire(() => window.jeu.session.camera.vue.echelle)));
  verifier(Math.abs(pres.y - 8) < 0.02, `de près, le doigt s’accroche au muret (${JSON.stringify(pres)})`);
  await photo('aimant-de-pres');
  await contexte.close();
  console.log(`Murs tracés, fermés, retouchés, rouverts et retrouvés (${vue}).`);
}

/** Le sol peint dehors et les toits sur poteaux : terrasse, cour entre murets, gomme, halle avec un étal, galerie, porche. */
async function sols(vue) {
  const ordi = vue === 'ordinateur';
  const contexte = await navigateur.newContext(ordi ? { viewport: { width: 1366, height: 768 }, locale: 'fr-FR' } : { viewport: VUES[vue], deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR' });
  const page = await contexte.newPage();
  derniere = page;
  page.on('console', (m) => m.type() === 'error' && erreurs.push(`sols ${vue} : ${m.text()}`));
  page.on('pageerror', (e) => erreurs.push(`sols ${vue} : ${e.stack}`));
  await page.goto(adresse);
  await entrer(page);
  const t = telephone(page, await contexte.newCDPSession(page));
  const { m, lire, etat, attendre } = t;
  if (ordi) {
    t.poser = async (p) => { await page.mouse.move(p.x, p.y, { steps: 4 }); await page.mouse.click(p.x, p.y); await attendre(380); };
    t.glisser = async (points, pause) => {
      await page.mouse.move(points[0].x, points[0].y);
      await page.mouse.down();
      for (const q of points.slice(1)) await page.mouse.move(q.x, q.y, { steps: 8 });
      if (pause) await pause();
      await page.mouse.up();
      await attendre(300);
    };
    await page.mouse.move(500, 400);
    await page.mouse.move(540, 440, { steps: 3 });
  }
  let n = 0;
  const photo = async (nom, net = true) => {
    if (net) await t.net(`sols ${vue}, ${nom}`);
    await attendre(net ? 700 : 120);
    erreurs.push(...(await controlerPlace(t, `sols ${vue}, ${nom}`)));
    await page.screenshot({ path: join(sortie, `sols-${vue}-${String(++n).padStart(2, '0')}-${nom}.png`) });
  };
  const toucher = async (x, y) => t.toucher(await m(x, y));
  const glisser = async (points, nom) => t.glisser(await Promise.all(points.map(([x, y]) => m(x, y))), nom && (() => photo(nom, false)));
  const surface = async () => ((await etat()).dallages ?? []).map((d) => [d.sol, d.cases.lignes.reduce((s, l) => { for (let i = 0; i < l.length; i += 2) s += l[i + 1] - l[i]; return s; }, 0) / 4]).sort().map((x) => x.join(' ')).join();
  /** Bâtir, bouton Mur, une hauteur, et une chaîne de coins. */
  const murs = async (hauteur, points) => {
    await t.main.matiere('Mur');
    await t.bouton(hauteur, '.portees-k');
    for (const [x, y] of points) await toucher(x, y);
    if (await page.locator('.outils button', { hasText: 'Plus tard' }).count()) await t.bouton('Ajouter', '.outils');
    if ((await lire(() => window.jeu.session.trace.coins)) > 0) await t.main.finir();
    await t.main.finir();
  };

  await t.net();
  await t.main.section('maison');
  await lire(() => window.jeu.session.camera.recadrer({ x0: 1, y0: 1, x1: 19, y1: 19 }, { marge: 0.2, anime: false }));
  await murs('Mur plein', [[3, 3], [9, 3], [9, 7], [3, 7], [3, 3]]);
  verifier((await etat()).maisons.length === 1, 'une maison');

  // Une terrasse de pavés devant la maison.
  await t.main.matiere('Sol');
  await photo('tiroir');
  await t.main.modele('Pavés de pierre');
  await t.bouton('1 m', '.outils');
  await lire(() => window.jeu.session.camera.recadrer({ x0: 1, y0: 1, x1: 19, y1: 19 }, { marge: 0.2, anime: false }));
  await glisser([[3.6, 8.2], [8.4, 8.2], [8.4, 9.4], [3.6, 9.4]], 'trait');
  await photo('trait-leve', false);
  const terrasse = await surface();
  verifier(/^paves \d/.test(terrasse), `une terrasse (${terrasse})`);
  await photo('terrasse');
  await t.bouton('Annuler', '.haut');
  verifier((await surface()) === '', 'un seul pas défait le trait');
  await photo('terrasse-annulee');
  await t.bouton('Refaire', '.haut');
  verifier((await surface()) === terrasse, 'et le refait');

  // La pièce, du même outil : tout en dalles, puis une moitié en parquet, dont on gomme un bout.
  const dedans = async () => { const [k] = (await etat()).maisons; return [k.pieces[0].sol, ...(k.dalles ?? []).map((d) => `${d.sol} ${d.cases.lignes.reduce((s, l) => { for (let i = 0; i < l.length; i += 2) s += l[i + 1] - l[i]; return s; }, 0)}`)].join(); };
  await t.main.finir();
  await t.main.modele('Dalles de pierre');
  await t.bouton('Remplir', '.outils');
  await toucher(6, 5);
  verifier((await dedans()) === 'pierre', `Remplir change tout le sol de la pièce (${await dedans()})`);
  await t.main.finir();
  await t.main.modele('Parquet ciré');
  await attendre(200);
  await glisser([[7.2, 4], [7.2, 6], [8.4, 6], [8.4, 4]], 'dedans-trait');
  const parquet = await dedans();
  verifier(/^pierre,parquet \d+$/.test(parquet) && (await surface()) === terrasse, `une moitié en parquet, sans déborder dehors (${parquet})`);
  await photo('dedans-moitie');
  await t.bouton('Gomme', '.outils');
  await toucher(8, 4);
  verifier((await dedans()) !== parquet && (await dedans()).startsWith('pierre,parquet'), 'la gomme rend le sol de la pièce');
  await photo('dedans-gomme');
  const interieur = await dedans();

  // Une cour entre des murets, remplie de gravier ; une zone ouverte est refusée.
  await t.main.finir();
  await murs('Muret', [[12.5, 3], [17.5, 3], [17.5, 9], [12.5, 9], [12.5, 3]]);
  await t.main.matiere('Sol');
  await t.main.modele('Gravier');
  await t.bouton('Remplir', '.outils');
  await toucher(15, 5.5);
  verifier(/^gravier (2[7-9]|3[0-2])/.test(await surface()), `la cour est remplie (${await surface()})`);
  await toucher(10, 13);
  verifier((await page.locator('.bulle').innerText()) === 'Cette zone n’est pas fermée.', 'une zone ouverte est refusée en clair');
  await photo('cour');
  await t.bouton('Gomme', '.outils');
  await glisser([[13.8, 5.5], [16.2, 5.5]], 'gomme');
  const gommee = await surface();
  verifier(!gommee.startsWith('gravier 30'), 'la gomme efface');
  await t.net();
  verifier(!(await lire(() => window.jeu.session.brosse.restes.length)), 'le trait fini laisse la place au moteur');
  await photo('gommee');
  await t.main.finir();

  // Une halle de marché sur poteaux, pavée en partie, avec un étal dessous.
  await murs('Poteaux', [[10.5, 11], [17.5, 11], [17.5, 16], [10.5, 16], [10.5, 11]]);
  let e = await etat();
  verifier(e.maisons.length === 2 && e.maisons.at(-1).pieces[0].sol === '', 'une halle, sans sol');
  await photo('halle');
  await t.main.modele('Gravier');
  await glisser([[12, 13.5], [16, 13.5]]);
  verifier((await surface()) !== gommee, 'on peint sous la halle');
  await t.main.finir();
  await t.main.section('ateliers');
  await t.main.modele('Étal de marché');
  await toucher(14, 13.6);
  verifier((await etat()).exterieurs.some((x) => x.type === 'etal'), 'un étal sous la halle');
  await t.main.finir();
  await photo('halle-toit');

  // Une galerie le long de la maison, et un porche sur son côté.
  await t.main.section('maison');
  await murs('Poteaux', [[9, 3], [10.5, 3], [10.5, 7], [9, 7]]);
  await murs('Poteaux', [[5, 3], [5, 1.6], [7, 1.6], [7, 3]]);
  e = await etat();
  verifier(e.maisons.length === 2 && e.maisons[0].salles.length === 3, `galerie et porche tiennent à la maison (${JSON.stringify([e.maisons.map((x) => x.salles), e.enceintes?.length, await lire(() => window.jeu.session.message)])})`);
  await toucher(9.8, 5);
  await photo('galerie');
  await t.main.agir('Sol');
  verifier(await page.locator('.tiroir button', { hasText: 'Sans sol' }).isVisible(), '« Sans sol » est proposé sous une galerie');
  await photo('sans-sol');
  await t.main.clic('.retour-k');
  await toucher(6, 5);
  await t.main.agir('Sol');
  verifier(!(await page.locator('.tiroir button', { hasText: 'Sans sol' }).isVisible()), 'mais pas dans une pièce');
  await t.bouton('Regarder', '.outils');
  await photo('regarder');

  verifier((await dedans()) === interieur, 'le sol peint dedans n’a pas bougé');
  const avant = [await surface(), await dedans(), (await etat()).maisons.length].join();
  await attendre(2300);
  await page.reload();
  await entrer(page);
  await t.net();
  verifier([await surface(), await dedans(), (await etat()).maisons.length].join() === avant, 'sols et halle reviennent après rechargement');
  await photo('recharge');
  await lire(() => window.jeu.session.partie.reglerHeure(22.5));
  await photo('nuit');

  // Un chemin de point en point, et le portail qu'il ouvre dans une clôture.
  await lire(() => { const { session: s } = window.jeu; s.partie.confirmer(); const { enceintes, dallages, ponts, ...e } = s.partie.etat; s.partie.valider({ ...e, maisons: [], meubles: [], exterieurs: [], traces: [] }); s.partie.reglerHeure(11); s.camera.recadrer({ x0: 2, y0: 2, x1: 18, y1: 16 }, { marge: 0.5, anime: false }); });
  await t.main.section('ateliers');
  await t.main.modele('Clôture de piquets');
  await toucher(4, 9);
  await toucher(16, 9);
  await t.main.finir();
  await t.main.finir();
  await t.main.section('maison');
  await t.main.matiere('Sol');
  await t.main.modele('Gravier');
  await toucher(7, 5);
  await photo('chemin-premier-point');
  await toucher(7, 13);
  verifier((await page.locator('.bulle').innerText()) === 'Un portail est posé dans la clôture.', 'le portail est annoncé');
  await toucher(14, 13);
  await photo('chemin');
  const portails = async () => (await etat()).traces.flatMap((x) => x.portails ?? []);
  verifier((await portails()).length === 1, 'un portail');
  await t.main.finir();
  await t.main.finir();
  await t.main.section('clotures');
  await toucher(13, 9);
  await t.main.agir('Portail');
  verifier((await portails()).length === 2, 'un second, à la main');
  await photo('portail-choisi');
  await glisser([[13, 9], [11, 9]], 'portail-glisse');
  await t.main.agir('Ouverture');
  await photo('portail-habitude');
  await t.bouton('Fermé la nuit', '.tiroir');
  await t.bouton('Regarder', '.outils');
  await lire(() => window.jeu.session.camera.recadrer({ x0: 5, y0: 5, x1: 13, y1: 13 }, { marge: 0, anime: false }));
  await attendre(300);
  await photo('portail-ouvert');
  const q = await m(7, 9);
  await (ordi ? page.mouse.click(q.x, q.y) : page.touchscreen.tap(q.x, q.y));
  await page.screenshot({ path: join(sortie, `sols-${vue}-battant-en-route.png`) });
  await attendre(400);
  verifier((await lire(() => { const { portes } = window.jeu.session.partie.etat; return Object.values(portes ?? {}).filter((p) => !p.ouverte).length; })) === 1, 'un toucher ferme le premier portail');
  await photo('portail-ferme');
  await lire(() => window.jeu.session.partie.reglerHeure(23));
  await photo('portail-nuit');

  // Sur la rivière du pays d'essai : gommer le pont, puis le rebâtir en deux touchers.
  await attendre(2300);
  await page.goto('about:blank');
  await page.goto(`${adresse}#essai`);
  await entrer(page, 'Nouveau pays');
  await page.locator('.entree').filter({ hasText: 'Pays d’essai' }).click();
  await page.waitForFunction(() => window.jeu?.moteur, null, { timeout: 90000 });
  const ponts = async () => (await etat()).ponts ?? [];
  const [pont] = await ponts();
  verifier(pont, 'le village a son pont');
  const y = pont.a.y;
  const [x0, x1] = [Math.min(pont.a.x, pont.b.x), Math.max(pont.a.x, pont.b.x)];
  const auPont = () => lire(([a, b, c]) => window.jeu.session.camera.recadrer({ x0: a - 5, y0: c - 7, x1: b + 5, y1: c + 7 }, { marge: 0, anime: false }), [x0, x1, y]);
  await auPont();
  await photo('pont');
  await t.main.modele('Terre battue');
  await auPont();
  await t.bouton('Gomme', '.outils');
  await toucher((x0 + x1) / 2, y);
  verifier(!(await ponts()).length, 'le pont est gommé');
  await photo('pont-gomme');
  await t.bouton('Gomme', '.outils');
  await toucher(x0 - 3, y);
  await toucher(x1 + 3, y);
  verifier((await ponts())[0]?.sol === 'terre_battue' && (await page.locator('.bulle').innerText()) === 'Un pont passera ici.', 'le sol peint d’une rive à l’autre fait encore un pont');
  await photo('pont-peint');
  // « Effacer le tracé », en bas, défait tout l'ouvrage : le pont d'avant est revenu ; on le touche, puis Enlever.
  await t.bouton('Effacer le tracé', '.outils');
  verifier((await ponts())[0]?.sol === pont.sol, 'Effacer le tracé rend le pont d’avant');
  await t.main.finir();
  await toucher((x0 + x1) / 2, y);
  await photo('pont-choisi');
  await t.main.agir('Enlever');
  verifier(!(await ponts()).length, 'Enlever ôte le pont');
  // Le même, de la case Pont : une rive, l'autre, puis Bâtir.
  await t.main.laCase('terrain', 'Pont');
  await photo('case-pont');
  await t.main.modele('Pont de bois');
  await auPont();
  await toucher(x0 - 3, y);
  await toucher(x1 + 3, y);
  verifier(!(await ponts()).length, 'rien n’est bâti avant « Bâtir »');
  await photo('pont-tire');
  await t.main.clic('.outils .terminer');
  verifier((await ponts())[0]?.sol === 'bois', 'un pont de bois d’une rive à l’autre');
  await photo('pont-bati');
  await t.bouton('Regarder', '.outils');
  await attendre(2300);
  await page.reload();
  await entrer(page, 'Reprendre');
  await t.net();
  verifier((await ponts()).length === 1, 'le pont revient après rechargement');
  await auPont();
  await lire(() => window.jeu.session.partie.reglerHeure(22.5));
  await photo('pont-nuit');
  await contexte.close();
  console.log(`Sols peints, remplis, gommés, et toits sur poteaux (${vue}).`);
}

/** L'objet reste en main, le temps s'arrête en Bâtir, la page Niveaux. */
async function decisions(vue) {
  const { contexte, page, t } = await ouvrir(vue);
  const photo = async (nom) => {
    await t.net(`${vue}, ${nom}`);
    await t.attendre(700);
    erreurs.push(...(await controlerPlace(t, `${vue}, ${nom}`)));
    await page.screenshot({ path: join(sortie, `${vue}-y-${nom}.png`) });
  };
  const heure = async () => (await t.etat()).horloge.heure;
  await t.main.section('ateliers');
  await t.main.modele('Chêne');
  for (let i = 0; i < 5; i++) {
    await t.toucher(await t.m(6.5 + (i % 3) * 3.2, 5.5 + Math.floor(i / 3) * 3.6));
    if (i === 2) await photo('en-main');
  }
  const arbres = (await t.etat()).exterieurs;
  verifier(arbres.length === 5, 'cinq arbres plantés à la suite');
  verifier(arbres.slice(1).every((a, i) => a.modele !== arbres[i].modele), 'deux voisins n’ont pas le même modèle');
  await t.main.finir();
  await photo('termine');
  verifier((await t.lire(() => window.jeu.session.main)) === null, 'Terminer lâche l’objet');

  const avant = await heure();
  await t.attendre(700);
  verifier((await heure()) > avant, 'le temps passe au Jardin');
  await t.main.section('maison');
  const arret = await heure();
  await t.main.matiere('Mur');
  await t.main.clic('.fort-k');
  await photo('mur-premiere-fois');
  await t.main.finir().catch(() => {});
  verifier((await heure()) === arret, 'le temps est arrêté dans Maison');
  const cx = await t.lire(() => window.jeu.session.camera.vue.cx);
  // Dans ce que le tiroir laisse voir du terrain.
  await t.glisser([await t.m(9, 1.5), await t.m(11, 1.5)]);
  verifier((await t.etat()).maisons.length === 0 && (await t.lire(() => window.jeu.session.camera.vue.cx)) < cx, 'en Bâtir, sans outil en main, un doigt déplace la carte');
  await t.bouton('Regarder', '.outils');
  await t.attendre(700);
  verifier((await heure()) > arret, 'le temps reprend en quittant Bâtir');

  await t.bouton('Catalogue', '.outils');
  await t.bouton('Niveaux', '.catalogue');
  await photo('niveaux');
  await t.bouton('Retour', '.catalogue');
  await t.bouton('Menu', '.outils');
  await contexte.close();
}

/** Sur un ordinateur : souris et clavier, sans aucun toucher. */
async function ordinateur(largeur, hauteur, complet) {
  const nomVue = `ordinateur-${largeur}`;
  const contexte = await navigateur.newContext({ viewport: { width: largeur, height: hauteur }, deviceScaleFactor: 1, locale: 'fr-FR' });
  const page = await contexte.newPage();
  derniere = page;
  page.on('console', (m) => m.type() === 'error' && erreurs.push(`${nomVue} : ${m.text()}`));
  page.on('pageerror', (e) => erreurs.push(`${nomVue} : ${e.stack}`));
  await page.goto(adresse);
  await entrer(page);
  const lire = (f, arg) => page.evaluate(f, arg);
  const etat = () => lire(() => window.jeu.session.partie.etat);
  const m = (x, y) => lire(([a, b]) => window.jeu.session.camera.versEcran({ x: a, y: b }), [x, y]);
  const vue = () => lire(() => ({ ...window.jeu.session.camera.vue }));
  const attendre = (ms) => page.waitForTimeout(ms);
  let n = 0;
  const photo = async (nom) => {
    await page.waitForFunction(() => window.jeu.moteur.pret(), null, { timeout: 8000 }).catch(() => {});
    await attendre(800);
    erreurs.push(...(await controlerPlace({ lire }, `${nomVue}, ${nom}`)));
    await page.screenshot({ path: join(sortie, `${nomVue}-${String(++n).padStart(2, '0')}-${nom}.png`) });
  };
  const cliquer = async (x, y, o) => {
    const p = await m(x, y);
    await page.mouse.click(p.x, p.y, o);
    await attendre(380);
  };
  const glisser = async (a, b, bouton = 'left') => {
    const [p, q] = [await m(...a), await m(...b)];
    await page.mouse.move(p.x, p.y);
    await page.mouse.down({ button: bouton });
    await page.mouse.move((p.x + q.x) / 2, (p.y + q.y) / 2, { steps: 6 });
    await page.mouse.move(q.x, q.y, { steps: 6 });
    await page.mouse.up({ button: bouton });
    await attendre(250);
  };
  const main = mainDe({ lire, attendre, toucher: async (p) => { await page.mouse.click(p.x, p.y); await attendre(300); } });
  const touche = async (k) => {
    await page.keyboard.press(k);
    await attendre(120);
  };

  await photo('depart');
  verifier(await terrainEntier(lire), 'au départ, tout le terrain est visible');
  verifier(await lire(() => document.documentElement.classList.contains('mode-clavier') && document.querySelectorAll('[data-touche]').length >= 7), 'à la souris, les touches sont montrées');
  const sansNom = await lire(() => [...document.querySelectorAll('#jeu button')].filter((b) => !(b.getAttribute('aria-label') || b.textContent.trim())).length);
  verifier(sansNom === 0, 'tous les boutons ont un nom');

  await touche('KeyC');
  await touche('KeyB');
  for (const [x, y] of [[6, 7], [11, 7], [11, 11], [6, 11], [6, 7]]) await cliquer(x, y);
  await touche('Escape');
  verifier((await etat()).maisons.length === 1, 'Échap dit non à la porte, et la pièce est tracée');
  // Échap encore : une pièce entière ne s'en va pas sans demander ; Échap y renonce. « Oui » la retire, Refaire la rend, toujours à bâtir.
  await touche('Escape');
  verifier(/Retirer ce tracé/.test(await page.locator('.question-terrain').innerText()) && (await etat()).maisons.length === 1, 'un gros tracé demande avant de partir');
  await photo('retirer-ce-trace');
  await touche('Escape');
  verifier(!(await page.locator('.question-terrain').isVisible()) && (await etat()).maisons.length === 1, 'Échap y renonce');
  await touche('Escape');
  await page.locator('.question-terrain .oui-cran').click();
  await attendre(200);
  verifier(!(await etat()).maisons.length && /Ton tracé n’était pas bâti.*Refaire/.test(await page.locator('.bulle').innerText()), 'Échap efface le tracé, et la bulle dit comment le ravoir');
  await page.keyboard.press('Control+Shift+KeyZ');
  await attendre(300);
  verifier((await etat()).maisons.length === 1 && await lire(() => window.jeu.session.partie.enTrace), 'Refaire le rend, à bâtir');
  await main.clic('.outils .terminer');
  await cliquer(8.5, 9);
  verifier((await etat()).maisons.length === 1 && await lire(() => !window.jeu.session.partie.enTrace), 'une pièce tracée à la souris');
  // Tout ce qu'on peut faire de la pièce est dans son petit menu, même dans une fenêtre basse (zoom à 125 et 150 %).
  for (const [l, haut] of [[largeur, hauteur], [Math.round(largeur / 1.25), Math.round(hauteur / 1.25)], [Math.round(largeur / 1.5), Math.round(hauteur / 1.5)]]) {
    await page.setViewportSize({ width: l, height: haut });
    await attendre(400);
    const noms = await toutSeVoit(lire);
    verifier(['Murs', 'Sol', 'Toit', 'Volets', 'Agrandir', 'Déplacer', 'Copier', 'Plan', 'Démolir'].every((x) => noms.includes(x)), `${l}x${haut} : toutes les actions de la pièce (${noms})`);
    const serres = await lire(() => { const b = (x) => document.querySelector(x).getBoundingClientRect(); return document.querySelector('.outils .rangee').scrollHeight <= innerHeight + 1 && b('.outils').right <= innerWidth + 0.5; });
    verifier(serres, `${l}x${haut} : la barre tient sans défiler`);
  }
  await page.setViewportSize({ width: largeur, height: hauteur });
  await attendre(400);
  await photo('piece');
  if (!complet) {
    await touche('Digit7');
    await photo('meubler');
    await page.keyboard.press('Shift+C');
    await photo('catalogue');
    await contexte.close();
    return;
  }

  // Molette, bouton droit, clavier : la carte.
  const avant = await vue();
  const p = await m(8, 9);
  await page.mouse.move(p.x, p.y);
  await page.mouse.wheel(0, -120);
  await attendre(500);
  const zoom = await vue();
  verifier(zoom.echelle > avant.echelle * 1.15, 'la molette zoome');
  const q = await m(8, 9);
  verifier(Math.hypot(p.x - q.x, p.y - q.y) < 2, 'autour du pointeur');
  await glisser([15, 14], [13, 13], 'right');
  const tire = await vue();
  verifier(tire.cx > zoom.cx + 1 && (await etat()).maisons.length === 1, 'le bouton droit bouge la carte sans rien tracer');
  await page.keyboard.down('KeyA');
  await attendre(350);
  await page.keyboard.up('KeyA');
  await attendre(400);
  verifier((await vue()).cx < tire.cx - 0.5, 'le clavier bouge la carte');
  await page.keyboard.down('Space');
  await glisser([15, 14], [14, 14]);
  await page.keyboard.up('Space');
  verifier((await etat()).horloge.vitesse === 0 && (await etat()).maisons.length === 1, 'Espace + glisser bouge la carte, sans toucher au temps');
  await touche('Home');
  await attendre(400);

  // Survol, porte au clavier.
  await cliquer(3, 15);
  const bord = await m(8, 9);
  await page.mouse.move(bord.x, bord.y);
  await attendre(150);
  verifier((await lire(() => document.querySelector('.scene').style.cursor)) === 'pointer', 'le pointeur annonce une chose à choisir');
  await main.section('maison');
  await cliquer(8, 11);
  await touche('p');
  await touche('Enter');
  await touche('Escape');
  verifier((await etat()).maisons[0].ouvertures.length === 1, 'une porte avec P');

  // Meubler.
  await touche('Digit7');
  await main.modele('Chaise');
  await cliquer(8, 8.6);
  await main.apresCarte();
  await main.finir();
  await cliquer(8, 8.6);
  const chaise = async () => (await etat()).meubles[0];
  const neuve = await chaise();
  await touche('t');
  verifier(Math.abs((await chaise()).angle - neuve.angle - Math.PI / 12) < 1e-6, 'T tourne de 15 degrés');
  await touche('Tab');
  verifier((await chaise()).modele !== neuve.modele, 'Tab change de modèle');
  await photo('meuble');
  await page.keyboard.press('Control+z');
  await attendre(100);
  verifier((await chaise()).modele === neuve.modele, 'Ctrl+Z annule');
  await page.keyboard.press('Control+y');
  await attendre(100);
  verifier((await chaise()).modele !== neuve.modele, 'Ctrl+Y refait');
  await page.keyboard.press('Control+c');
  await attendre(100);
  verifier((await etat()).meubles.length === 1 && await page.locator('.outils .terminer', { hasText: 'Bâtir' }).isVisible(), 'Ctrl+C montre la copie');
  await touche('Enter');
  verifier((await etat()).meubles.length === 2, 'Entrée la bâtit');
  await touche('Delete');
  verifier((await etat()).meubles.length === 1, 'Suppr supprime');

  await touche('F1');
  verifier(await lire(() => { const [r, d] = document.querySelector('.aide .cadre-r').children; return /Clavier et souris/.test(r.textContent) && !d.hidden && d.children.length > 5; }), 'F1 commence par « Clavier et souris », déplié');
  await photo('touches');
  await touche('Escape');
  verifier(await lire(() => document.querySelector('.aide').hidden), 'Échap ferme le panneau');

  // Écrire dans un champ ne déclenche rien.
  await touche('Digit7');
  await attendre(300);
  verifier(await lire(() => { const o = document.querySelector('.sections-k'); return o.scrollWidth <= o.clientWidth + 1 && [...o.children].every((b) => b.getBoundingClientRect().right <= innerWidth); }), 'toutes les sections se voient');
  await photo('onglets');
  await page.keyboard.press('Shift+C');
  await page.locator('.catalogue input').fill('');
  await page.locator('.catalogue input').pressSequentially('rm2 lit');
  verifier((await page.locator('.catalogue input').inputValue()) === 'rm2 lit' && (await lire(() => window.jeu.session.outil)) === 'meubler', 'aucun raccourci pendant la saisie');
  await touche('Escape');
  await touche('Escape');
  await touche('Digit8');
  await photo('jardin');
  await touche('h');
  await photo('menu');
  await contexte.close();

  // Un ordinateur tactile : le doigt fait disparaître les touches, la souris les ramène.
  const mixte = await navigateur.newContext({ viewport: { width: largeur, height: hauteur }, hasTouch: true, locale: 'fr-FR' });
  const pm = await mixte.newPage();
  await pm.goto(adresse);
  await entrer(pm);
  const mode = () => pm.evaluate(() => document.documentElement.className.match(/mode-\w+/)[0]);
  await pm.touchscreen.tap(300, 600);
  verifier((await mode()) === 'mode-doigt', 'un toucher passe en mode doigt');
  await pm.waitForTimeout(1100);
  await pm.mouse.move(300, 300);
  await pm.mouse.move(340, 330, { steps: 4 });
  verifier((await mode()) === 'mode-clavier', 'la souris repasse en mode clavier');
  await mixte.close();
}

/** Coût de l'interface seule et fluidité, processeur ralenti quatre fois. */
async function mesurer() {
  const { contexte, t } = await ouvrir('portrait', 4);
  await t.lire(() => window.jeu.session.partie.reglerVitesse(1));
  await t.bouton('Poser une maison toute faite');
  await t.main.clic('.ligne-k', 'Maison d’artisan en L');
  await t.toucher(await t.m(10, 9));
  await t.net();
  const lignes = [];
  const relever = async (cas) => {
    const [c, d] = await t.lire(() => [window.jeu.boucle.cout(), window.jeu.moteur.diagnostic()]);
    lignes.push({ cas, 'interface ms': c.moyen.toFixed(2), 'interface pire ms': c.pire.toFixed(1), 'moteur ms': d.msMoyen.toFixed(1), 'images/s': d.ips.toFixed(0), 'retard du geste ms': d.retardGesteMs.toFixed(0) });
    if (c.moyen > 3) erreurs.push(`${cas} : l’interface coûte ${c.moyen.toFixed(2)} ms par image`);
  };
  const va = async (a, b) => {
    const l = [a];
    for (let i = 0; i < 12; i++) l.push(i % 2 ? a : b);
    await t.glisser(l, () => t.attendre(20));
  };
  await t.bouton('Regarder', '.outils');
  await t.toucher(await t.m(3, 17));
  await va({ x: 120, y: 500 }, { x: 260, y: 380 });
  await relever('carte déplacée');
  await t.main.section('maison');
  const piece = await t.lire(() => {
    const s = window.jeu.session;
    const m = s.partie.etat.maisons[0];
    const p = m.pieces[0].contour;
    const c = p.reduce((a, q) => ({ x: a.x + q.x / p.length, y: a.y + q.y / p.length }), { x: 0, y: 0 });
    return { x: m.x + c.x * Math.cos(m.angle) - c.y * Math.sin(m.angle), y: m.y + c.x * Math.sin(m.angle) + c.y * Math.cos(m.angle) };
  });
  await t.toucher(await t.m(piece.x, piece.y));
  const mur = await t.lire(() => {
    const s = window.jeu.session;
    const m = s.partie.etat.maisons[0];
    const xs = m.pieces[0].contour.map((p) => p.x + m.x);
    const ys = m.pieces[0].contour.map((p) => p.y + m.y);
    return { x: Math.min(...xs), y: (Math.min(...ys) + Math.max(...ys)) / 2 };
  });
  await va(await t.m(mur.x, mur.y), await t.m(mur.x - 1.6, mur.y));
  await relever('mur tiré');
  console.table(lignes);
  await contexte.close();
}

/** Dans la page : du sol nu, sans rien qui réponde au doigt, à `loin` mètres au moins du personnage. Ni près d'un mur, d'une porte ou d'un portail : à une largeur de doigt, on les touche encore, et un toit s'ouvre. */
const SOL_NU = (loin) => {
  const { session: s } = window.jeu;
  const p = s.promeneur.ou();
  const maisons = s.partie.etat.maisons.map((h) => s.boiteDe({ genre: 'maison', maisonId: h.id })).filter(Boolean);
  const libre = (q) => maisons.every((b) => q.x < b.x0 - 2 || q.x > b.x1 + 2 || q.y < b.y0 - 2 || q.y > b.y1 + 2)
    && [0, 1, 2, 3, 4, 5, 6, 7].every((k) => !s.objetEn({ x: q.x + 1.2 * Math.cos(k * 0.785), y: q.y + 1.2 * Math.sin(k * 0.785) })) && !s.objetEn(q);
  for (let r = loin; r < loin + 9; r += 0.5) for (let a = 0; a < 6.3; a += 0.3) {
    const q = { x: p.x + r * Math.cos(a), y: p.y + r * Math.sin(a) };
    if (s.recolte.sol(q) && !s.recolte.sous(q, 30) && libre(q)) return q;
  }
  return null;
};
/** Une vraie partie neuve : dans les premières heures, chaque toucher du sol envoie le personnage, quoi qu'il fasse alors de lui-même. */
async function debutant(vue) {
  const ordi = vue === 'ordinateur';
  const contexte = await navigateur.newContext(ordi ? { viewport: { width: 1366, height: 768 }, locale: 'fr-FR' } : { viewport: VUES[vue], deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR' });
  const page = await contexte.newPage();
  derniere = page;
  page.on('pageerror', (e) => erreurs.push(`debutant ${vue} : ${e.stack}`));
  await page.goto(`${adresse}#essai`);
  await entrer(page, 'Nouveau pays');
  await page.locator('#nom-pays').fill('Débutant');
  await page.locator('.entree').filter({ hasText: 'Petit pays' }).click();
  await creerPays(page);
  await page.waitForFunction(() => window.jeu?.moteur, null, { timeout: 60000 });
  const t = telephone(page, await contexte.newCDPSession(page));
  const { m, lire, attendre } = t;
  if (ordi) t.poser = async (p) => { await page.mouse.move(p.x, p.y, { steps: 4 }); await page.mouse.click(p.x, p.y); await attendre(380); };
  await lire(() => window.jeu.session.changerOutil('agir'));
  const vus = new Set();
  for (let i = 0; i < 8; i++) {
    // Une touffe de sol nu, à quelques pas de lui, au milieu de l'écran.
    const nu = await lire(SOL_NU, 3);
    verifier(nu, 'du sol nu près de lui');
    await lire((q) => window.jeu.session.camera.recadrer({ x0: q.x - 7, y0: q.y - 7, x1: q.x + 7, y1: q.y + 7 }, { marge: 0, anime: false }), nu);
    await attendre(200);
    const fait = await lire(() => { const { genre, cle } = window.jeu.session.partie.etat.simulation.personnes.find((p) => p.id === 'joueur').activite; return `${genre}/${cle ?? ''}`; });
    vus.add(fait);
    await t.toucher(await m(nu.x, nu.y));
    const [vers, dit] = await lire(() => [window.jeu.session.promeneur.repere(), window.jeu.session.message?.texte ?? '']);
    verifier(vers && Math.hypot(vers.x - nu.x, vers.y - nu.y) < 2.5, `débutant, toucher ${i + 1}, il faisait ${fait} : il part vers l’endroit touché (${JSON.stringify([nu, vers, dit])})`);
    // Il arrive, puis se remet à ce qu'il veut : le toucher suivant le prend en plein ouvrage, s'il s'en trouve un de lui-même.
    await lire(() => window.jeu.session.partie.reglerVitesse(3));
    await page.waitForFunction(() => { const p = window.jeu.session.partie.etat.simulation.personnes.find((x) => x.id === 'joueur'); return !p.activite.halte && !['oisif', 'se_deplacer', 'vaquer'].includes(p.activite.genre); }, null, { timeout: 9000 }).catch(() => {});
    await lire(() => window.jeu.session.partie.reglerVitesse(1));
  }
  await page.screenshot({ path: join(sortie, `debutant-${vue}.png`) });
  verifier([...vus].some((x) => !/^(oisif|vaquer)/.test(x)), `au moins un toucher en plein ouvrage (${[...vus].join(', ')})`);
  await contexte.close();
  console.log(`Un débutant envoie son personnage d’un toucher (${vue}) ; il faisait : ${[...vus].join(', ')}.`);
}
/** Chapitre 3, premier morceau : on touche le sol, le personnage s'y rend ; on le retrouve au même endroit après rechargement. */
async function personnage(vue) {
  const ordi = vue === 'ordinateur';
  const contexte = await navigateur.newContext(ordi ? { viewport: { width: 1366, height: 768 }, locale: 'fr-FR' } : { viewport: VUES[vue], deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR' });
  const page = await contexte.newPage();
  derniere = page;
  page.on('console', (m) => m.type() === 'error' && erreurs.push(`personnage ${vue} : ${m.text()}`));
  page.on('pageerror', (e) => erreurs.push(`personnage ${vue} : ${e.stack}`));
  await page.goto(`${adresse}#essai`);
  await entrer(page, 'Nouveau pays');
  await page.locator('.entree').filter({ hasText: 'Pays d’essai' }).click();
  await page.waitForFunction(() => window.jeu?.moteur, null, { timeout: 90000 });
  const t = telephone(page, await contexte.newCDPSession(page));
  const { m, lire, attendre } = t;
  if (ordi) {
    t.poser = async (p) => { await page.mouse.move(p.x, p.y, { steps: 4 }); await page.mouse.click(p.x, p.y); await attendre(380); };
    await page.mouse.move(500, 400);
    await page.mouse.move(540, 440, { steps: 3 });
  }
  let n = 0;
  const photo = async (nom) => {
    await t.net(`personnage ${vue}, ${nom}`);
    await attendre(300);
    erreurs.push(...(await controlerPlace(t, `personnage ${vue}, ${nom}`)));
    await page.screenshot({ path: join(sortie, `personnage-${vue}-${String(++n).padStart(2, '0')}-${nom}.png`) });
  };
  const ou = () => lire(() => window.jeu.session.promeneur.ou());
  const but = () => lire(() => window.jeu.session.promeneur.repere());
  const bulle = () => page.locator('.bulle').innerText();
  const arrive = () => page.waitForFunction(() => !window.jeu.session.promeneur.repere(), null, { timeout: 180000 });
  const ecart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const autour = async (p, d = 9) => { await lire(([q, k]) => window.jeu.session.camera.recadrer({ x0: q.x - k, y0: q.y - k, x1: q.x + k, y1: q.y + k }, { marge: 0, anime: false }), [p, d]); await attendre(150); };
  const debut = await ou();
  verifier(debut, 'le personnage est dans le pays dès l’ouverture');

  // Le conseil de départ, une seule fois.
  await page.waitForFunction(() => /(Touche|Clique sur) Agir pour commander/.test(document.querySelector('.bulle').textContent), null, { timeout: 15000 });
  await autour(debut);
  await photo('depart');

  // En Regarder, toucher le sol ne lui dit rien.
  await t.toucher(await m(Math.round(debut.x) + 3.5, Math.round(debut.y) + 5.5));
  verifier(!(await but()), 'Regarder ne donne aucun ordre');
  await t.bouton('Agir', '.outils');
  await page.waitForFunction(() => /pour l’y envoyer/.test(document.querySelector('.bulle').textContent), null, { timeout: 15000 });

  // Ce pays a sept champs tracés : il en bêche un, le joueur l'a demandé. Un simple toucher ne l'en détourne pas ; la bulle dit le geste, et le geste l'envoie.
  await page.waitForFunction(() => window.jeu.session.promeneur.occupe, null, { timeout: 15000 });
  await autour(await ou());
  const pres = await lire(SOL_NU, 3);
  await t.toucher(await m(pres.x, pres.y));
  verifier(!(await but()) && /(tiens le doigt|fais un clic droit) sur le sol/.test((await bulle()).replace(/\u00a0/g, ' ')), `occupé, un toucher ne le dérange pas, et le geste est dit (${await bulle()})`);
  await photo('occupe');
  await t.derouler(await m(pres.x, pres.y));
  await photo('tenir-le-sol');
  await t.cran('Aller');
  verifier(await but(), 'tenir le doigt l’envoie');
  // La suite regarde quelqu'un que rien n'occupe.
  await lire(() => { const { session: s } = window.jeu; s.ouvrir(null); const e = s.partie.etat; s.partie.vivre({ ...e, simulation: { ...e.simulation, travailSeul: false } }); s.promeneur.aller(s.promeneur.ou()); });
  await page.waitForFunction(() => !window.jeu.session.promeneur.occupe && !window.jeu.session.promeneur.repere(), null, { timeout: 60000 });
  Object.assign(debut, await ou());
  await autour(debut);

  // En Agir, il va où l'on touche ; le repère reste jusqu'à l'arrivée.
  const cible = await lire(SOL_NU, 4.5);
  await t.toucher(await m(cible.x, cible.y));
  const vers = await but();
  verifier(vers && ecart(vers, cible) < 2.5, `il part vers l’endroit touché (${JSON.stringify([debut, cible, vers])})`);
  await photo('en-marche');
  await arrive();
  const la = await ou();
  verifier(ecart(la, vers) < 0.3 && ecart(la, debut) > 2, `il est arrivé (${JSON.stringify([la, vers])})`);
  verifier(!(await lire(() => window.jeu.session.peutAnnuler)), 'une marche ne s’annule pas');

  // Une porte et un toit gardent leur effet.
  const maison = await lire(() => { const { session: s } = window.jeu; const p = s.promeneur.ou(); const k = s.partie.etat.maisons.map((x) => ({ id: x.id, b: s.boiteDe({ genre: 'maison', maisonId: x.id }) })).sort((a, b) => Math.hypot(a.b.x0 - p.x, a.b.y0 - p.y) - Math.hypot(b.b.x0 - p.x, b.b.y0 - p.y))[0]; return { id: k.id, x: (k.b.x0 + k.b.x1) / 2, y: (k.b.y0 + k.b.y1) / 2 }; });
  await autour(maison);
  await t.toucher(await m(maison.x, maison.y));
  verifier((await lire((id) => window.jeu.session.toits.has(id), maison.id)) && !(await but()), 'toucher un toit l’ouvre, sans envoyer personne');

  // Entré dans une maison au toit fermé, on ne le voit plus : « Moi » ouvre ce toit.
  await lire((k) => { const { session: s } = window.jeu; s.partie.reglerVitesse(3); s.promeneur.aller(k); s.basculerToitDe(k.id); }, maison);
  await arrive();
  await lire(() => window.jeu.session.partie.reglerVitesse(1));
  await page.waitForSelector('.moi:visible');
  await (ordi ? page.locator('.moi').click() : page.locator('.moi').tap());
  await attendre(1500);
  verifier((await lire((id) => window.jeu.session.toits.has(id), maison.id)) && !(await page.locator('.moi').isVisible()), '« Moi » ouvre le toit qui le cache');
  await photo('sous-son-toit');

  // Sorti de l'écran, un bouton le ramène.
  Object.assign(la, await ou());
  await autour({ x: la.x + 60, y: la.y });
  await page.waitForSelector('.moi:visible');
  await photo('hors-de-vue');
  await (ordi ? page.locator('.moi').click() : page.locator('.moi').tap());
  await attendre(1500);
  // Il a pu bouger pendant les captures : c'est là où il est maintenant qui compte.
  Object.assign(la, await ou());
  const e = await m(la.x, la.y);
  const z = await lire(() => window.jeu.session.camera.zone);
  verifier(e.x > z.x0 && e.x < z.x1 && e.y > z.y0 && e.y < z.y1 && !(await page.locator('.moi').isVisible()), '« Moi » ramène la vue sur lui');
  await photo('retrouve');

  // Au milieu du lac : au plus près, et on dit pourquoi.
  const lac = await lire(() => { const { session: s } = window.jeu; const [p] = s.partie.etat.ponts; return { x: Math.max(p.a.x, p.b.x) + 2, y: p.a.y - 14 }; });
  await autour(lac, 14);
  await t.toucher(await m(lac.x, lac.y));
  await attendre(1200);
  verifier(/s’arrête au plus près|s’en approche/.test(await bulle()), `l’avis dit pourquoi (${await bulle()})`);
  verifier(await but(), 'il part quand même, au plus près');
  await photo('au-plus-pres');

  // Le temps arrêté, il attend.
  await lire(() => window.jeu.session.partie.reglerVitesse(0));
  const arret = await ou();
  await autour(arret, 14);
  // Il peut s'être arrêté dans une maison : on touche un bout de sol que rien d'autre ne prend.
  const sol = await lire((p) => {
    const { session: s } = window.jeu;
    for (let r = 3; r < 12; r++) for (let a = 0; a < 6.2; a += 0.4) {
      const q = { x: p.x + r * Math.cos(a), y: p.y + r * Math.sin(a) };
      if (!s.viser(s.camera.versEcran(q)).cible && !s.recolte.sous(q, 6)) return q;
    }
    return null;
  }, arret);
  verifier(sol, 'un bout de sol libre près de lui');
  await t.toucher(await m(sol.x, sol.y));
  verifier(/Le temps est arrêté/.test(await bulle()), `le temps arrêté se dit (${await bulle()})`);
  await attendre(1200);
  verifier(ecart(await ou(), arret) < 0.05, 'et il ne bouge pas');
  await lire(() => window.jeu.session.partie.reglerVitesse(3));
  await arrive();
  // Arrivé, il range de lui-même : on arrête le temps pour comparer.
  await lire(() => window.jeu.session.partie.reglerVitesse(0));
  const fin = await ou();
  await attendre(2300);
  await page.reload();
  await entrer(page, 'Reprendre');
  await t.net();
  const revenu = await ou();
  verifier(ecart(revenu, fin) < 0.05, `il est au même endroit après rechargement (${JSON.stringify([fin, revenu])})`);

  // Un pays neuf, presque tout dans la brume : il va au bord du connu, l'avis invite à toucher encore, et la brume recule sous ses pas.
  await attendre(400);
  await page.goto('about:blank');
  await page.goto(`${adresse}#graine=7`);
  await entrer(page, 'Nouveau pays');
  await page.locator('#nom-pays').fill('Brumes');
  await page.locator('.entree').filter({ hasText: 'Petit pays' }).click();
  await creerPays(page);
  await page.waitForFunction(() => window.jeu?.moteur, null, { timeout: 90000 });
  await t.net();
  const ouLibre = await ou().then((q) => ({ x: Math.floor(q.x) + 0.5, y: Math.floor(q.y) + 0.5 }));
  // À l'arrivée, le panneau de départ ne le cache pas.
  const [luiPx, panneau] = [await m((await ou()).x, (await ou()).y), await page.locator('.invite').boundingBox()];
  verifier(panneau && !(luiPx.x > panneau.x - 12 && luiPx.x < panneau.x + panneau.width + 12 && luiPx.y > panneau.y - 12 && luiPx.y < panneau.y + panneau.height + 12), `on voit son personnage à l’arrivée (${JSON.stringify([luiPx, panneau])})`);
  await photo('arrivee-pays-neuf');
  // Un premier toucher à côté du panneau de départ le referme.
  await t.toucher({ x: 40, y: vue === 'portrait' ? 600 : 250 });
  await t.bouton('Agir', '.outils');
  await attendre(6500);
  const connu = () => lire(() => window.jeu.session.partie.etat.carte.decouvert.lignes.reduce((k, l) => { for (let i = 0; i < l.length; i += 2) k += l[i + 1] - l[i]; return k; }, 0));
  await lire(() => { const { session: s } = window.jeu; s.partie.reglerVitesse(3); window.sauvees = 0; const f = s.partie.sauver.bind(s.partie); s.partie.sauver = () => { window.sauvees++; f(); }; window.debutBrume = performance.now(); });
  const avantBrume = await connu();
  const voiles = await lire(() => {
    const { session: s } = window.jeu;
    const { decouvert: d } = s.partie.etat.carte;
    const k = s.partie.etat.terrain.largeur / d.largeur;
    const p = s.promeneur.ou();
    const vu = (x, y) => { const l = d.lignes[Math.floor(y / k)] ?? []; for (let i = 0; i < l.length; i += 2) if (l[i] <= Math.floor(x / k) && Math.floor(x / k) < l[i + 1]) return true; return false; };
    // Un endroit voilé par direction : derrière une montagne, la brume ne recule pas.
    const trouves = [];
    for (let a = 0; a < 64; a += 5) for (let r = 10; r < 150; r += 2) { const q = { x: p.x + r * Math.cos((a * Math.PI) / 32), y: p.y + r * Math.sin((a * Math.PI) / 32) }; if (q.x > 12 && q.y > 12 && q.x < s.partie.etat.terrain.largeur - 12 && q.y < s.partie.etat.terrain.hauteur - 12 && !vu(q.x, q.y)) { trouves.push(q); break; } }
    return trouves;
  });
  verifier(voiles.length, 'un endroit dans la brume');
  let leve = false;
  for (const [i, voile] of voiles.entries()) {
    if (leve) break;
    await autour(voile, 14);
    await t.toucher(await m(voile.x, voile.y));
    if (!i) {
      // Long à trouver, le chemin donne son avis un peu plus tard, après une découverte s'il y en a une.
      await page.waitForFunction(() => /bord de la brume\. (Touche|Clique) encore/.test(document.querySelector('.bulle').textContent), null, { timeout: 20000 }).catch(() => {});
      verifier(/bord de la brume\. (Touche|Clique) encore/.test(await bulle()), `l’avis invite à toucher encore (${await bulle()})`);
      await photo('bord-de-la-brume');
    }
    await arrive();
    leve = (await connu()) > avantBrume;
  }
  verifier(leve, 'la brume recule quand il marche');
  await attendre(4500);
  const [ecrits, secondes] = await lire(() => [window.sauvees, (performance.now() - window.debutBrume) / 1000]);
  verifier(ecrits > 0 && ecrits <= secondes, `la découverte s’enregistre, sans surcharge (${ecrits} en ${secondes.toFixed(0)} s)`);
  await autour(await ou(), 16);
  await photo('brume-levee');
  // La petite carte, ouverte, suit la brume pendant la marche.
  await (ordi ? page.locator('.petite-carte').click() : page.locator('.petite-carte').tap());
  await attendre(400);
  const image = () => lire(() => document.querySelector('.carte-pays canvas').toDataURL());
  const [petite, dejaVu] = [await image(), await connu()];
  let suit = false;
  for (const v of [...voiles].reverse()) {
    await lire((q) => window.jeu.session.promeneur.aller(q), v);
    await arrive();
    if ((await connu()) === dejaVu) continue;
    await attendre(300);
    suit = (await image()) !== petite;
    break;
  }
  verifier(suit, 'la petite carte montre ce qu’il découvre');
  await photo('petite-carte');
  await t.bouton('Regarder', '.outils');
  await arrive();
  await lire(() => window.jeu.session.partie.reglerVitesse(0));
  const vuAvant = await connu();
  const ici = await ou();
  await attendre(1500);
  await page.reload();
  await entrer(page, 'Reprendre');
  await t.net();
  verifier((await connu()) >= vuAvant && ecart(await ou(), ici) < 0.05, 'ce qu’il a découvert est gardé, et sa place aussi');

  // Un mur bâti sur lui, en pause (bâtir est ici immédiat, pour ne pas attendre un chantier) : il est poussé à côté aussitôt, et l'écran le montre. Enfermé, il le dit ; une porte le libère.
  await lire((q) => { const { session: s } = window.jeu; const e = s.partie.etat; s.partie.vivre({ ...e, simulation: { ...e.simulation, personnes: e.simulation.personnes.map((x) => ({ ...x, x: q.x, y: q.y, chemin: [], activite: { genre: 'oisif', etape: 'faire' } })), seulement: 'recolte', faits: undefined, batis: undefined } }); s.partie.reglerVitesse(1); s.partie.reglerHeure(12); }, ouLibre);
  await t.main.section('maison');
  await autour(ouLibre, 7);
  await t.main.matiere('Mur');
  await t.bouton('Mur plein', '.tiroir');
  const { x: px, y: py } = ouLibre;
  for (const [x, y] of [[px - 3, py], [px + 3, py], [px + 3, py + 5], [px - 3, py + 5], [px - 3, py]]) await t.toucher(await m(x, y));
  if (await page.locator('.outils button', { hasText: 'Plus tard' }).count()) await t.bouton('Plus tard', '.outils');
  await t.main.finir();
  const pousse = await ou();
  verifier((await t.etat()).horloge.vitesse === 0 && Math.abs(pousse.y - py) > 0.25, `poussé hors du mur, le temps arrêté (${JSON.stringify([ouLibre, pousse])})`);
  await photo('pousse-hors-du-mur');
  await lire((q) => { const { session: s } = window.jeu; const e = s.partie.etat; s.partie.vivre({ ...e, simulation: { ...e.simulation, personnes: e.simulation.personnes.map((x) => ({ ...x, x: q.x, y: q.y + 2.5, chemin: [] })) } }); }, ouLibre);
  // Le signe au-dessus de lui, et la phrase qui l'explique, sans rien demander.
  await t.bouton('Regarder', '.outils');
  await autour(ouLibre, 9);
  await page.waitForFunction(() => /^Tu es enfermé/.test(document.querySelector('.alerte-grave')?.getAttribute('aria-label') ?? ''), null, { timeout: 15000 });
  verifier(/^Toi\s*Enfermé, sans porte$/.test(await page.locator('.alerte-grave').innerText()), 'en court : « Toi », « Enfermé, sans porte »');
  await photo('signe');
  await t.bouton('Agir', '.outils');
  await autour(ouLibre, 9);
  await t.toucher(await m(px + 1, py - 5));
  await page.waitForFunction(() => /^Il est enfermé/.test(document.querySelector('.bulle').textContent), null, { timeout: 15000 }).catch(() => {});
  verifier((await bulle()).replace(/\s+/g, ' ') === 'Il est enfermé : ouvre-lui un passage, une porte ou un portail dans ce qui l’entoure.', `enfermé, il le dit en entier (${await bulle()})`);
  await photo('enferme');
  await contexte.close();
  console.log(`Le personnage marche, s’arrête au plus près et se retrouve (${vue}).`);
}

/** Récolter et stocker : la petite carte d'un arbre, le bois qui arrive, l'endroit épuisé, l'ordre arrêté, la page Royaume, le rechargement. */
async function recolte(vue) {
  const ordi = vue === 'ordinateur';
  const contexte = await navigateur.newContext(ordi ? { viewport: { width: 1366, height: 768 }, locale: 'fr-FR' } : { viewport: VUES[vue], deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR' });
  const page = await contexte.newPage();
  derniere = page;
  page.on('console', (m) => m.type() === 'error' && erreurs.push(`recolte ${vue} : ${m.text()}`));
  page.on('pageerror', (e) => erreurs.push(`recolte ${vue} : ${e.stack}`));
  await page.goto(`${adresse}#graine=7`);
  await entrer(page, 'Nouveau pays');
  await page.locator('#nom-pays').fill('Hautefutaie');
  await page.locator('.entree').filter({ hasText: 'Petit pays' }).click();
  await creerPays(page);
  await page.waitForFunction(() => window.jeu?.moteur, null, { timeout: 90000 });
  const t = telephone(page, await contexte.newCDPSession(page));
  const { m, lire, attendre } = t;
  if (ordi) {
    t.poser = async (p) => { await page.mouse.move(p.x, p.y, { steps: 4 }); await page.mouse.click(p.x, p.y); await attendre(380); };
    await page.mouse.move(500, 400);
    await page.mouse.move(540, 440, { steps: 3 });
  }
  let n = 0;
  const photo = async (nom) => {
    await t.net(`recolte ${vue}, ${nom}`);
    await attendre(500);
    erreurs.push(...(await controlerPlace(t, `recolte ${vue}, ${nom}`)));
    await page.screenshot({ path: join(sortie, `recolte-${vue}-${String(++n).padStart(2, '0')}-${nom}.png`) });
  };
  const autour = async (p, d = 8) => { await lire(([q, k]) => window.jeu.session.camera.recadrer({ x0: q.x - k, y0: q.y - k, x1: q.x + k, y1: q.y + k }, { marge: 0, anime: false }), [p, d]); await attendre(150); };
  const vitesse = (v) => lire((x) => window.jeu.session.partie.reglerVitesse(x), v);
  const bois = async () => Number((await page.locator('.case-res[data-id="bois"] .nombre').innerText()).replace(/\D/g, ''));
  const carte = t.crans;
  if (ordi) t.souris = true;
  const taches = async () => (await t.etat()).simulation.taches.length;
  const vide = async () => verifier(await passer(page, 120, () => !window.jeu.session.partie.etat.simulation.taches.length), 'le travail se finit');

  await t.net();
  await attendre(700);
  // La ligne du haut et les cinq boutons.
  verifier((await page.locator(ordi ? '.modes .bi' : '.outils .bi').allInnerTexts()).map((x) => x.trim()).join() === PRINCIPAUX.join(), 'cinq boutons dans la barre');
  verifier((await bois()) === 49, `le baluchon, ses trois bûches de plus, et le bois du puits apporté par la caravane, se comptent dans la bande (${await bois()})`);
  verifier(!(await page.locator('.haut button[aria-label="Annuler"]').isVisible()), 'rien à annuler : Annuler et Refaire sont cachés');
  const [lui, panneau] = [await lire(() => { const { session: s } = window.jeu; return s.camera.versEcran(s.promeneur.ou()); }), await page.locator('.invite').boundingBox()];
  verifier(!(lui.x > panneau.x && lui.x < panneau.x + panneau.width && lui.y > panneau.y && lui.y < panneau.y + panneau.height), 'le panneau ne couvre pas le personnage');
  await photo('arrivee');
  verifier((await lire(() => window.jeu.session.outil)) === 'regarder', 'on arrive en Regarder');

  // Tous les arbres et rochers de chez soi, du plus proche au plus lointain, que rien ne couvre.
  const { arbres, rochers } = await lire(() => {
    const { session: s } = window.jeu;
    const p = s.promeneur.ou();
    const vus = new Map();
    s.camera.recadrerTerrain(false);
    for (let y = p.y - 19; y < p.y + 19; y += 0.5) for (let x = p.x - 19; x < p.x + 19; x += 0.5) {
      const c = s.recolte.sous({ x, y }, 0);
      if (!c?.sauvageId) continue;
      const v = vus.get(c.sauvageId) ?? { id: c.sauvageId, x: 0, y: 0, k: 0 };
      vus.set(c.sauvageId, { ...v, x: v.x + x, y: v.y + y, k: v.k + 1 });
    }
    const liste = [];
    for (const v of vus.values()) {
      const q = { x: v.x / v.k, y: v.y / v.k };
      if (s.recolte.sous(q, 0)?.sauvageId !== v.id) continue;
      s.recolte.ouvrir({ sauvageId: v.id });
      const l = s.recolte.lire().lignes[0];
      liste.push({ ...q, id: v.id, genre: l.id, permis: l.sorte === 'proposee', d: Math.hypot(q.x - p.x, q.y - p.y) });
    }
    s.ouvrir(null);
    liste.sort((a, b) => a.d - b.d);
    return { arbres: liste.filter((x) => x.genre === 'couper' && x.permis), rochers: liste.filter((x) => x.genre === 'casser' && x.permis) };
  });
  verifier(arbres.length > 1 && rochers.length, `des arbres et un rocher chez soi (${arbres.length}, ${rochers.length})`);

  // Toucher un arbre, couper.
  const [arbre, autre] = arbres;
  // Le panneau de départ se replie quand on change de mode, et ne revient pas.
  await t.bouton('Agir', '.outils');
  verifier((await lire(() => window.jeu.session.outil)) === 'agir', 'on est en Agir');
  await t.bouton('Construire', '.outils');
  await t.main.reculer();
  if (!(await lire(() => window.jeu.session.visite))) await t.main.reculer();
  verifier((await lire(() => window.jeu.session.outil)) === 'agir', 'quitter Construire ramène en Agir');
  await t.bouton('Regarder', '.outils');
  verifier(!(await page.locator('.invite').isVisible()), 'le panneau ne revient pas');
  // En Regarder, un arbre se nomme, sans carte ni ordre.
  await autour(arbre);
  await t.toucher(await m(arbre.x, arbre.y));
  verifier(!(await page.locator('.tiroir').isVisible()) && /En Agir/.test(await page.locator('.bulle').innerText()), 'en Regarder, aucun ordre');
  await photo('regarder');
  await t.bouton('Agir', '.outils');
  verifier((await page.locator(`${ordi ? '.modes' : '.outils'} .bi[aria-pressed="true"]`).innerText()).trim().startsWith('Agir'), 'Agir est le mode en cours');
  await photo('agir');
  // Du bois tombé au pied d'un arbre a son propre menu, et il peut y rester : on touche alors l'arbre à côté du tas, comme le ferait un joueur.
  const dessus = (x) => lire((a) => {
    const { recolte } = window.jeu.session;
    for (let r = 0; r <= 2; r += 0.25) for (let k = 0; k < (r ? 12 : 1); k++) { const p = { x: a.x + r * Math.cos((k * Math.PI) / 6), y: a.y + r * Math.sin((k * Math.PI) / 6) }; if (recolte.sous(p, 12)?.sauvageId === a.id) return p; }
    return { x: a.x, y: a.y };
  }, x);
  const dessusDe = async (x) => { const q = await dessus(x); return m(q.x, q.y); };
  const ouvrir = async (x) => { await autour(x); const q = await dessus(x); await t.derouler(await m(q.x, q.y)); const la = await lire(() => window.jeu.session.recolte.ouverte); verifier(la?.sauvageId === x.id, `c’est bien elle (${JSON.stringify([la, x])})`); };
  // Un toucher simple nomme l'arbre et apprend le geste, sans fenêtre ; sur ordinateur, le clic simple ouvre la sienne.
  await autour(arbre);
  await t.toucher(await m(arbre.x, arbre.y));
  if (ordi) {
    verifier(await page.locator('.roulette').isVisible(), 'un clic simple ouvre la fenêtre de l’arbre');
    await page.keyboard.press('Escape');
    await attendre(200);
  } else verifier(!(await page.locator('.tiroir').isVisible()) && !(await page.locator('.roulette').isVisible()) && /(Tiens le doigt|Clic droit) pour agir/.test(await page.locator('.bulle').innerText()), `le geste s’apprend (${await page.locator('.bulle').innerText()})`);
  await photo('nommer');
  // Glisser hors du menu, sans avoir levé le doigt : il s'efface, et lever ne fait rien.
  await t.tenirEtGlisser(await m(arbre.x, arbre.y), 'dehors', async () => verifier(await lire(() => window.jeu.session.roulette.dehors && !document.querySelector('.cran.vise')), 'dehors, rien n’est visé'));
  verifier(!(await page.locator('.roulette').isVisible()) && (await taches()) === 0, 'le menu est fermé, et rien n’est demandé');
  // Sans croix ni mot de pause, chaque façon de fermer répond, et ne demande rien.
  await fermetures(t, page, () => ouvrir(arbre));
  verifier((await taches()) === 0, 'fermer ne demande rien');
  await ouvrir(arbre);
  verifier(/Couper : Donne \d+ bûches · environ .*journée.*Ramasser des branches/.test(await carte()), `ce que l’arbre donne se lit (${await carte()})`);
  await photo('arbre');
  await t.cran('Couper');
  verifier((await taches()) === 1, 'l’ordre est donné');
  await t.derouler(await m(arbre.x, arbre.y));
  verifier(/Arrêter : couper/.test(await carte()), `il peut s’arrêter (${await carte()})`);
  await vitesse(5);
  await page.waitForFunction(() => window.jeu.session.partie.etat.simulation.taches[0].fait > 0.8, null, { timeout: 180000 });
  await vitesse(1);
  await attendre(700);
  verifier(/\d+ % fait/.test(await carte()), `l’avancement se lit (${await carte()})`);
  await photo('en-travail');

  // L'arbre tombe : un tiers du bois est là. Arrêté, il reste couché et ne redonne rien ; redemandé, il reprend.
  await vitesse(5);
  await page.waitForFunction(() => window.jeu.session.partie.etat.simulation.entames?.length === 1, null, { timeout: 120000 });
  await vitesse(1);
  await attendre(700);
  const donne = () => lire(() => window.jeu.session.partie.etat.simulation.entames[0].donne);
  const tiers = await donne();
  const total = await lire(() => window.jeu.session.partie.etat.simulation.entames[0].bois);
  await photo('arbre-tombe');
  if (!/Arrêter : couper/.test(await carte())) await ouvrir(arbre);
  await t.cran('Arrêter');
  await attendre(700);
  await autour(arbre);
  await photo('arbre-laisse');
  verifier((await taches()) === 0 && (await donne()) === tiers, 'arrêté, l’arbre tombé reste là');
  await ouvrir(arbre);
  verifier((await carte()).includes(`Couper : Donne ${total - tiers} bûches ·`), `il ne reste que ce qu’il n’a pas donné (${await carte()})`);
  await photo('arbre-a-reprendre');
  await t.cran('Couper');
  verifier((await taches()) === 1 && (await donne()) === tiers, 'redemandé, il reprend sans rien redonner');
  await t.derouler(await dessusDe(arbre));

  // Ailleurs en plein travail : il y va, puis reprend.
  if (ordi) await page.keyboard.press('Escape'); else await t.toucher(await m(arbre.x, arbre.y));
  await attendre(200);
  verifier(!(await page.locator('.roulette').isVisible()) && (await taches()) === 1, 'un toucher à côté referme la barre, sans rien changer');
  await photo('cadran-du-travail');
  const la = await lire(() => window.jeu.session.promeneur.ou());
  await lire((p) => window.jeu.session.promeneur.aller({ x: p.x + 3, y: p.y + 3 }), la);
  await attendre(300);
  verifier((await taches()) === 1, 'l’ordre n’est pas perdu quand il s’éloigne');
  await vitesse(5);
  const avant = await bois();
  await vide();
  await page.waitForFunction((k) => Number(document.querySelector('.case-res[data-id="bois"] .nombre').textContent.replace(/\D/g, '')) > k, avant, { timeout: 60000 });
  await vitesse(1);
  verifier((await t.etat()).simulation.marques.some((x) => x.genre === 'souche'), 'il reste une souche');
  verifier(!(await lire(() => window.jeu.session.peutAnnuler)), 'le travail ne s’annule pas avec Annuler');
  await autour(arbre);
  await photo('arbre-abattu');

  // Ramasser jusqu'à l'épuisement, et lire le refus.
  await ouvrir(autre);
  // D'un seul geste : tenir, glisser d'un cran, lever.
  await lire(() => window.jeu.session.roulette.fermer());
  await t.tenirEtGlisser(await m(autre.x, autre.y), 1, async () => { verifier(/Branches/.test(await page.locator('.cran.vise').innerText()), 'la deuxième ligne est visée'); await photo('glisser'); });
  verifier((await taches()) === 1, 'lever le doigt lance l’action');
  await vitesse(5);
  await vide();
  await vitesse(1);
  await attendre(800);
  await ouvrir(autre);
  await lire(() => window.jeu.session.roulette.tourner(1));
  await attendre(250);
  verifier(/reviens dans \d+ jours/.test(await carte()) && (await page.locator('.cran.vise').getAttribute('data-sorte')) === 'refusee', `l’endroit est épuisé (${await carte()})`);
  await photo('epuise');

  // Un ordre, puis arrêté.
  await t.cran('Couper');
  await attendre(400);
  verifier((await taches()) === 1, 'un ordre');
  await ouvrir(autre);
  await t.cran('Arrêter');
  verifier((await taches()) === 0, 'l’ordre est arrêté depuis la même barre');

  // Trois arbres demandés : la carte « Ce que je fais » dit l'ordre, et on le change.
  await lire((ids) => { const { session: s } = window.jeu; for (const id of ids) { s.recolte.derouler({ sauvageId: id }, { x: 0, y: 0 }, { x: 100, y: 300 }, false); s.roulette.lancer('couper'); } }, arbres.slice(1, 4).map((x) => x.id));
  await autour(autre);
  const file = page.locator('.carte-file');
  const appuyer = (l) => (ordi ? l.click() : l.tap());
  await appuyer(page.locator('.vie'));
  await attendre(700);
  const b = await file.boundingBox();
  const taille = page.viewportSize();
  verifier(b.x >= 0 && b.y >= 0 && b.x + b.width <= taille.width && b.y + b.height <= taille.height, `la file tient dans l’écran (${JSON.stringify(b)})`);
  const rangs = () => lire(() => { const { personnes: [p], taches: l } = window.jeu.session.partie.etat.simulation; return p.ordres.map((x) => x.cle).filter((k) => l.some((x) => `t:${x.id}` === k)); });
  const avantFile = await rangs();
  verifier(avantFile.length === 3 && /Ensuite [23]/.test((await file.innerText()).replace(/\s+/g, ' ')) && !(await file.locator('[data-cle^="file/t:"]').count()), `trois ordres dans la file, repliée (${await file.innerText()})`);
  await photo('file');
  await t.deplierFile('suite');
  await appuyer(file.locator(`[data-cle="file/${avantFile[2]}"]`));
  await attendre(700);
  await photo('file-ouverte');
  // Mesurés d'un seul coup : la fiche se redessine à chaque pour cent d'ouvrage.
  verifier((await lire(() => { const l = [...document.querySelectorAll('.carte-file .outil-bulle')]; return l.length === 4 && Math.min(...l.map((x) => Math.min(x.offsetWidth, x.offsetHeight))); })) >= 38, 'quatre boutons, assez grands');
  // Défilée tout en bas, la liste y reste quand l'ouvrage avance.
  const bas = await lire(() => { const c = document.querySelector('.carte-file .corps-file'); c.scrollTop = 9999; return c.scrollTop; });
  await attendre(2500);
  verifier(await lire((x) => Math.abs(document.querySelector('.carte-file .corps-file').scrollTop - x) < 2, bas), `la liste reste où on l’a mise (${bas})`);
  await lire(() => { document.querySelector('.carte-file .corps-file').scrollTop = 0; });
  // « Plus tôt », deux fois au même endroit : la ligne reste ouverte et ses boutons sous le doigt.
  const tot = file.locator('.monter-bulle');
  await appuyer(tot);
  // Ce que l'on vient de faire se dit à côté des petites barres, sans rien couvrir de la bulle.
  await page.locator('.annonces > .bulle.visible').waitFor({ timeout: 4000 });
  await attendre(300);
  const [message, barres, carteFile] = [await page.locator('.annonces > .bulle').boundingBox(), await page.locator('.vie').boundingBox(), await file.boundingBox()];
  verifier(message.x >= barres.x + barres.width && message.x + message.width <= taille.width && Math.abs(message.y + message.height - barres.y - barres.height) <= 2 && message.y + message.height <= carteFile.y + 1, `le message est à côté des petites barres (${JSON.stringify([message, barres, carteFile])})`);
  await photo('file-message');
  await attendre(400);
  verifier((await rangs())[1] === avantFile[2], `le dernier monte d’un rang (${await rangs()})`);
  await appuyer(tot);
  await attendre(700);
  verifier((await rangs())[0] === avantFile[2], `le dernier passe devant (${await rangs()})`);
  verifier((await file.locator('.outils-bulle').count()) === 1, 'un seul ouvrage montre ses boutons');
  await appuyer(file.locator('.tout-bulle', { hasText: 'Tout arrêter' }));
  await attendre(700);
  verifier(!(await rangs()).length && (await taches()) === 0, 'tout est arrêté, et rien n’est plus demandé');
  await lire(() => { const { session: s } = window.jeu; s.montrerFile(false); for (const x of [...s.partie.etat.simulation.taches]) { s.recolte.derouler({ sauvageId: x.sauvageId }, { x: 0, y: 0 }, { x: 100, y: 300 }, false); s.roulette.lancer('couper'); } s.roulette.fermer(); });
  verifier((await taches()) === 0, 'plus rien n’est demandé');
  // Le même menu, la nuit.
  const apparence = async (nom) => { await t.bouton('Menu', '.outils'); await t.bouton(nom, '.tiroir'); await lire(() => window.jeu.session.ouvrir(null)); await attendre(500); };
  await apparence('Sombre');
  await ouvrir(autre);
  await photo('menu-sombre');
  await lire(() => window.jeu.session.roulette.fermer());
  await appuyer(page.locator('.vie'));
  await attendre(600);
  await photo('file-sombre');
  await lire(() => window.jeu.session.montrerFile(false));
  await apparence('Clair');

  const chezLui = await lire(() => ({ ...window.jeu.session.promeneur.ou() }));
  // Hautes herbes et sol nu : la paille des toits, et ce qu'on trouve par terre.
  const herbe = await lire(() => {
    const { session: s } = window.jeu;
    const p = s.promeneur.ou();
    for (let r = 2; r < 60; r += 0.7) for (let a = 0; a < 6.28; a += 0.8 / r) {
      const q = { x: p.x + r * Math.cos(a), y: p.y + r * Math.sin(a) };
      const c = s.recolte.sous(q, 0);
      if (!c?.sauvageId) continue;
      s.recolte.ouvrir(c);
      const oui = s.recolte.lire().lignes.some((l) => l.id === 'faucher' && l.sorte === 'proposee');
      s.ouvrir(null);
      if (oui) return { ...q, id: c.sauvageId };
    }
    return null;
  });
  verifier(herbe, 'des hautes herbes à faucher');
  await ouvrir(herbe);
  await photo('faucher');
  await t.cran('Faucher');
  await vide();
  await lire(() => window.jeu.session.ouvrir(null));
  await attendre(300);
  verifier((await t.etat()).simulation.stocks.reduce((k, s) => k + (s.contenu.paille ?? 0), 0) > 32, 'la paille est là');
  const nu = await lire(() => {
    const { session: s } = window.jeu;
    const p = s.promeneur.ou();
    for (let r = 3; r < 40; r++) for (let a = 0; a < 6.2; a += 0.5) {
      const q = { x: p.x + r * Math.cos(a), y: p.y + r * Math.sin(a) };
      if (s.recolte.sol(q) && !s.recolte.sous(q, 6)) return q;
    }
    return null;
  });
  verifier(nu, 'un pré ou un sous-bois');
  await autour(nu);
  await t.derouler(await m(nu.x, nu.y));
  verifier(/Aller ici/.test(await carte()), `un appui long montre ce qu’on y trouve (${await carte()})`);
  await photo('sol-nu');
  await t.aCote();
  await attendre(300);

  // Un bûcher posé depuis Construire ; Annuler et Refaire reviennent, sous la ligne sur un téléphone debout.
  await t.main.section('ateliers');
  await photo('reserves-a-poser');
  await t.main.modele('Bûcher');
  await attendre(300);
  // Là où il se trouvait avant d'aller faucher : son terrain y est dégagé.
  const libre = { x: chezLui.x + 2, y: chezLui.y + 3 };
  await autour(libre);
  let poses = 0;
  for (const [dx, dy] of [[0, 0], [3, 0], [-5, 0], [0, 4], [0, -7], [5, 5], [-6, 5], [7, 1], [-7, 1], [1, 7]]) {
    await t.toucher(await m(libre.x + dx, libre.y + dy));
    poses = (await t.etat()).exterieurs.filter((e) => e.type === 'bucher').length;
    if (poses) break;
  }
  verifier(poses === 1, 'un bûcher est posé');
  await t.main.finir();
  verifier(await page.locator('.haut button[aria-label="Annuler"]').isVisible(), 'Annuler est revenu');
  if (vue === 'portrait') {
    const [ligne, a] = [await page.locator('.bande-res').boundingBox(), await page.locator('.haut button[aria-label="Annuler"]').boundingBox()];
    verifier(a.y >= ligne.y + ligne.height - 1 && a.x > 250, 'juste sous la ligne, à droite');
  }
  await t.bouton('Regarder', '.outils');
  verifier(await page.locator('.haut button[aria-label="Annuler"]').isVisible() && !(await page.locator('.haut button[aria-label="Refaire"]').isVisible()), 'Annuler seul reste un moment');
  await photo('bucher-pose');
  await attendre(10500);
  verifier(!(await page.locator('.haut button[aria-label="Annuler"]').isVisible()), 'puis il s’efface');
  await t.bouton('Agir', '.outils');
  await vitesse(5);
  verifier(await passer(page, 240, () => window.jeu.session.partie.etat.simulation.stocks.some((s) => s.objetId && s.contenu.bois > 3)), 'le bûcher se bâtit, puis se remplit');
  await vitesse(1);

  // La page Royaume : le temps continue.
  if (ordi) { await page.keyboard.press('KeyR'); await attendre(400); } else await t.bouton('Royaume', '.outils');
  await page.waitForSelector('.royaume:visible');
  const h0 = (await t.etat()).horloge.heure;
  await attendre(1500);
  verifier((await t.etat()).horloge.heure !== h0, 'le temps continue quand la page est ouverte');
  await photo('royaume');
  // « Toi » a le même dessin que la bulle de la carte.
  await page.locator('.file-r [data-cle="file/pli-suite"]').click();
  await page.locator('.file-r [data-cle="file/pli-seul"]').click();
  await attendre(300);
  const seul = page.locator('.file-r [data-cle="file/fabriquer-seul"]');
  verifier((await seul.getAttribute('role')) === 'switch' && (await seul.getAttribute('aria-checked')) === 'false', 'un interrupteur, éteint');
  await seul.click();
  await page.locator('.file-r [data-cle="file/fabriquer-seul"][aria-checked="true"]').waitFor({ timeout: 4000 });
  await seul.scrollIntoViewIfNeeded();
  await photo('royaume-toi');
  await seul.click();
  await page.locator('.file-r [data-cle="file/fabriquer-seul"][aria-checked="false"]').waitFor({ timeout: 4000 });
  await versPage({ page, ordi, attendre }, 'Gens', 'Mes gens');
  await page.locator('[data-cle="gens-fiche/joueur"]').click();
  verifier((await page.locator('.royaume .jauges-r').count()) === 1, 'ses jauges et sa santé, dans sa fiche');
  await photo('royaume-gens');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await attendre(300);
  verifier(!(await page.locator('.royaume').isVisible()), 'Échap referme la page');
  const bande = page.locator('.bande-res');
  const toucherBande = async () => { await (ordi ? bande.click() : bande.tap()); await attendre(500); };
  // La bande ouvre un tiroir juste dessous, sans quitter la carte ; la retoucher, ou toucher ailleurs, le referme.
  await toucherBande();
  const tiroirRes = page.locator('.tiroir-res');
  const vues = await tiroirRes.locator('.case-tiroir').evaluateAll((l) => l.map((x) => ({ nom: x.lastElementChild.textContent, manque: x.classList.contains('manque'), q: x.querySelector('b').textContent, l: Math.round(x.getBoundingClientRect().width), coupe: x.scrollWidth > x.clientWidth + 1 })));
  const nombreDe = (x) => Number(x.q.replace(/[^\d]/g, ''));
  verifier(vues.length > 4 && vues.length <= 20 && vues.slice(0, 4).map((x) => x.nom).join() === 'Bois,Pierre,Nourriture,Pièces' && vues.slice(4).every((x) => nombreDe(x) > 0 || x.manque) && new Set(vues.map((x) => x.l)).size <= 2 && !vues.some((x) => x.coupe), `les quatre de la bande, puis seulement ce que l’on a, ou qui manque à un chantier (${JSON.stringify(vues)})`);
  const hautTiroir = await tiroirRes.evaluate((e) => [e.offsetHeight, innerHeight, e.scrollHeight <= e.clientHeight, [...e.querySelectorAll('.case-tiroir')].map((x) => x.offsetHeight)]);
  verifier(hautTiroir[2] && (vue !== 'portrait' || hautTiroir[0] < hautTiroir[1] / 2) && Math.min(...hautTiroir[3]) <= 42, `le tiroir est bas (${JSON.stringify(hautTiroir)})`);
  await photo('tiroir-reserves');
  await toucherBande();
  verifier(!(await tiroirRes.isVisible()), 'retoucher la bande le referme');
  await toucherBande();
  await t.toucher({ x: page.viewportSize().width / 2, y: page.viewportSize().height * 0.8 });
  verifier(!(await tiroirRes.isVisible()), 'toucher ailleurs aussi');
  await toucherBande();
  await t.bouton('Voir les réserves', '.tiroir-res');
  await attendre(500);
  // Une page couvre tout : ni les jauges ni un message ne passent devant. Sur ordinateur, c'est un panneau : les jauges restent à côté.
  verifier((await lire(() => { const b = document.querySelector('.vie').getBoundingClientRect(); return !!document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)?.closest('.royaume'); })) === !ordi, ordi ? 'les jauges restent à côté du panneau' : 'la page couvre les jauges');
  verifier(!(await tiroirRes.isVisible()), 'et la page prend sa place');
  await page.locator('.royaume [data-cle="rangee/rangements"]').click();
  await attendre(300);
  verifier(/Bûcher|Tas de bois/.test(await page.locator('.royaume .contenu').innerText()), 'la bande ouvre les réserves, avec le bûcher');
  verifier((await page.locator('.royaume .case-std').count()) > 0 && (await page.locator('.royaume .case-std.pale-r').count()) === 0, 'rien à zéro, sauf ce qui manque');
  await photo('royaume-reserves');
  await page.locator('.royaume .retour').click();
  await attendre(300);

  // Un travail en cours, puis recharger : tout est là.
  await ouvrir(rochers[0]);
  await t.cran('Casser');
  verifier(await passer(page, 48, () => window.jeu.session.partie.etat.simulation.taches[0]?.fait > 0.5), 'le rocher est entamé');
  await vitesse(0);
  await attendre(700);
  await t.derouler(await m(rochers[0].x, rochers[0].y));
  verifier(!/pause/i.test(await page.locator('.roulette').innerText()), 'le petit menu ne répète pas que le temps est arrêté');
  verifier(await pauseEnHaut(lire), 'le temps arrêté se lit en haut, le petit menu ouvert');
  // Même un menu trop long pour l'écran, juste sous le bouton du temps, ne le cache pas.
  await lire(() => { const { session: s } = window.jeu; const f = s.recolte.lire(); const [l] = f.lignes; const v = s.recolte.lire; window.rendre = () => { delete s.recolte.lire; }; s.recolte.lire = () => ({ ...v.call(s.recolte), lignes: [...Array(24)].map((_, i) => ({ ...l, id: `essai-${i}`, nom: `Action ${i}` })) }); s.roulette.ouvrir({ x: 40, y: 60 }, false, false); s.roulette.lancer('+reste'); });
  await attendre(400);
  const long = await lire(() => { const { roulette: r, camera: c } = window.jeu.session; return { defile: r.suites.avant || r.suites.apres, place: r.place, zone: c.zone, lignes: r.crans.length }; });
  verifier(long.defile, `un long menu défile (${JSON.stringify(long)})`);
  verifier(await pauseEnHaut(lire), `et ne cache pas « Pause » (${JSON.stringify(long)})`);
  await photo('long-menu-en-pause');
  await lire(() => window.rendre());
  await t.aCote();
  await t.derouler(await m(rochers[0].x, rochers[0].y));
  await photo('rocher-en-pause');
  const garde = async () => { const { simulation: s, exterieurs } = await t.etat(); const trie = (_, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x); return JSON.stringify([s.stocks, s.taches, s.marques, exterieurs, s.pieces], trie); };
  const range = await garde();
  await attendre(2300);
  await page.reload();
  await entrer(page, 'Reprendre');
  await t.net();
  const relu = await garde();
  verifier(relu === range, `réserves, travaux, souches et baluchon sont retrouvés (${range} puis ${relu})`);
  await vitesse(1);
  await t.bouton('Agir', '.outils');
  await ouvrir(rochers[0]);
  verifier(/% fait/.test(await carte()), 'le travail en cours aussi');
  await photo('retrouve');
  await contexte.close();
  console.log(`On récolte et on range (${vue}).`);
}

/** Un petit pays tout neuf, sur l'un des trois écrans, et de quoi y jouer. */
/** Le morceau que chaque essai allume, tant qu'il est éteint dans le jeu. */
const ALLUME = { noir: 'maisons', meublesneufs: 'maisons', reservespleines: 'maisons', cultures: 'cultures', entretien: 'cultures,peche,outils,usure', terre: 'cultures,peche,outils,usure,terre,attelage,montagne', 'batir-niveaux': 'niveaux', rangs: 'niveaux,metiers', etages: 'etages,fours' };
/** Place le joueur à ce niveau de richesse : l'essai porte sur autre chose que ce qu'il faut pour y monter. */
const auNiveau = (lire, n) => lire((k) => { const { session: s } = window.jeu; const e = s.partie.etat; s.partie.vivre({ ...e, simulation: { ...e.simulation, richesse: { ...e.simulation.richesse, niveau: k, rang: Math.ceil(k / 5) } } }); s.version++; }, n);
async function paysNeuf(vue, prefixe, recit, texte) {
  const ordi = vue === 'ordinateur';
  const contexte = await navigateur.newContext(ordi ? { viewport: { width: 1366, height: 768 }, locale: 'fr-FR' } : { viewport: VUES[vue], deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR' });
  const page = await contexte.newPage();
  derniere = page;
  page.on('console', (m) => m.type() === 'error' && erreurs.push(`${prefixe} ${vue} : ${m.text()}`));
  page.on('pageerror', (e) => erreurs.push(`${prefixe} ${vue} : ${e.stack}`));
  await page.goto(`${adresse}#graine=7${ALLUME[prefixe] ? `&allume=${ALLUME[prefixe]}` : ''}`);
  if (texte) {
    // Une partie préparée d'avance, recollée comme le ferait un joueur.
    await entrer(page, 'Reprendre une partie copiée');
    await page.locator('.dialogue textarea').fill(texte);
    await page.locator('.dialogue .principal').click();
  } else {
    await entrer(page, 'Nouveau pays');
    await page.locator('#nom-pays').fill('Clairval');
    await page.locator('.entree').filter({ hasText: 'Petit pays' }).click();
    await creerPays(page, !!recit);
  }
  await page.waitForFunction(() => window.jeu?.moteur, null, { timeout: 90000 });
  const t = telephone(page, await contexte.newCDPSession(page));
  const { m, lire, attendre } = t;
  if (ordi) {
    t.souris = true;
    t.poser = async (p) => { await page.mouse.move(p.x, p.y, { steps: 4 }); await page.mouse.click(p.x, p.y); await attendre(380); };
    await page.mouse.move(500, 400);
    await page.mouse.move(540, 440, { steps: 3 });
  }
  if (recit) await recit(page, t);
  await t.net();
  let n = 0;
  const photo = async (nom) => {
    await t.net(`${prefixe} ${vue}, ${nom}`);
    await attendre(500);
    erreurs.push(...(await controlerPlace(t, `${prefixe} ${vue}, ${nom}`)));
    await page.screenshot({ path: join(sortie, `${prefixe}-${vue}-${String(++n).padStart(2, '0')}-${nom}.png`) });
  };
  const autour = async (p, d = 8) => {
    await lire(([q, k]) => window.jeu.session.camera.recadrer({ x0: q.x - k, y0: q.y - k, x1: q.x + k, y1: q.y + k }, { marge: 0, anime: false }), [p, d]);
    await attendre(150);
    // Sur une machine lente, une barre qui change de taille recadre encore la carte : on attend qu'elle ne bouge plus avant de viser.
    let vu = '';
    for (let k = 0; k < 20; k++) { const v = await lire(() => { const { vue: c } = window.jeu.session.camera; return [c.cx, c.cy, c.echelle].map((x) => x.toFixed(2)).join(); }); if (v === vu) break; vu = v; await page.waitForTimeout(80); }
  };
  const o = {
    ordi, contexte, page, t, m, lire, attendre, photo, autour,
    /** Coin de son premier terrain : il arrive au milieu des 40 mètres. */
    depart: await lire(() => { const p = window.jeu.session.promeneur.ou(); return { x: Math.round(p.x) - 20, y: Math.round(p.y) - 20 }; }),
    carte: async () => (await page.locator('.tiroir').innerText()).replace(/\s+/g, ' '),
    /** Tout ce que l'on lit pendant un ouvrage : la consigne en haut, la ligne du prix en bas, et sa phrase entière pour la voix. */
    bandeau: () => lire(() => { const [c, l] = ['.consigne', '.ligne-prix-k'].map((x) => document.querySelector(x)); return [c?.offsetParent && c.innerText, l?.offsetParent && [...l.querySelectorAll(':scope > b, i')].map((x) => x.textContent).join(' '), l?.offsetParent && l.getAttribute('aria-label')].filter(Boolean).join(' | ').replace(/\s+/g, ' '); }),
    /** Les quantités de la ligne du prix. */
    puces: () => page.locator('.ligne-prix-k i').count(),
    passer: (h, fini) => passer(page, h, fini),
    /** Monte la maison de la caravane, à l'écart d'elle ; rend son milieu. */
    async monterMaison() {
      await t.bouton('1. Monter ma maison', '.invite');
      const c = await lire(() => { const { caravane: x } = window.jeu.session.partie.etat.simulation; return { x: x.x, y: x.y }; });
      const chez = { x: o.depart.x + (c.x > o.depart.x + 20 ? 10 : 30), y: o.depart.y + (c.y > o.depart.y + 20 ? 10 : 30) };
      await autour(chez, 6);
      await attendre(300);
      await t.toucher(await m(chez.x, chez.y));
      verifier((await t.etat()).maisons.length === 1, `la maison est tracée (${await o.bandeau()})`);
      await t.bouton('Agir', '.outils');
      return chez;
    },
    /** Les huttes posées : la caravane du départ est un objet de plus. */
    huttes: async () => (await t.etat()).exterieurs.filter((e) => e.type === 'hutte_branches').length,
    /** Une hutte en main, comme depuis Construire, Jardin, Abris. */
    prendreHutte: () => lire(() => { const { session: s } = window.jeu; s.changerOnglet('jardin'); s.ouvrir(null); s.placer({ genre: 'exterieur', type: 'hutte_branches', modele: 0 }); }),
    /** Une réserve bien garnie : l'essai porte sur les chantiers, pas sur la coupe du bois. */
    garnir: () => lire(() => { const { partie } = window.jeu.session; const e = partie.etat; const [s, ...reste] = e.simulation.stocks; partie.vivre({ ...e, simulation: { ...e.simulation, stocks: [{ ...s, contenu: { ...s.contenu, bois: 400, pierre: 200, paille: 400, pain: 200, graines_plants: 40 } }, ...reste] } }); }),
    /** Bâtit là ce que l'on a en main, puis Terminer. */
    async poser(p) { await t.toucher(await m(p.x, p.y)); await t.main.finir(); },
    /** Une bande de champ, par le milieu des cases : sur leur limite, un arrondi décale le pinceau d'un mètre, et l'herbe laissée entre deux bandes en ferait deux champs. */
    bande: (de, a, y) => o.peindre({ x: de + 0.5, y: y + 0.5 }, { x: a + 0.5, y: y + 0.5 }),
    /** Peint d'un trait, au doigt ou à la souris. */
    async peindre(a, b) {
      const [p, q] = [await m(a.x, a.y), await m(b.x, b.y)];
      if (!ordi) return t.glisser([p, q]);
      await page.mouse.move(p.x, p.y);
      await page.mouse.down();
      await page.mouse.move(q.x, q.y, { steps: 14 });
      await page.mouse.up();
      await attendre(200);
    },
    /** Garde ce qui compte, clés triées, pour comparer avant et après un rechargement. */
    garde: () => lire(() => { const trie = (_, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x); const { simulation: s, maisons, meubles, exterieurs } = window.jeu.session.partie.etat; return JSON.stringify([s.stocks, s.chantiers, s.parcelles, s.lettres, s.terrainOffert, maisons.length, meubles.length, exterieurs.length], trie); }),
    async recharger() { await attendre(2300); await page.reload(); await entrer(page, 'Reprendre'); await t.net(); },
  };
  return o;
}

/** En Construire, toucher quelqu'un ou une bête ne fait rien de leur côté : on reste où l'on est, et une bulle le dit la première fois. */
async function sourdEnConstruire(o, quoi, p, premiere = false) {
  const { t, m, lire, autour } = o;
  await lire(() => { const { session: s } = window.jeu; s.roulette.fermer(); s.partie.reglerVitesse(0); });
  await t.main.section('champs');
  await lire(() => window.jeu.session.ouvrir(null));
  await autour(p, 5);
  await o.attendre(300);
  await (o.ordi ? t.toucher(await m(p.x, p.y)) : t.poser(await m(p.x, p.y)));
  const e = await lire(() => { const { session: s } = window.jeu; return { visite: s.visite, roulette: s.roulette.ouverte, famille: s.familles.carte, choix: s.selection.cible, dit: s.message?.texte ?? '' }; });
  verifier(!e.visite && !e.roulette && !e.famille && !e.choix && (!premiere || /En Construire, on ne parle à personne/.test(e.dit)), `en Construire, ${quoi} ne répond pas (${JSON.stringify(e)})`);
}

/**
 * Un tiroir qui paraît, sur un appareil qui peine : l'écran garde la première image de l'animation, et les boutons sont déjà à leur place. On fige cette
 * image, on relève où chaque bouton y est dessiné, puis l'on compare avec sa vraie place ; et l'on touche là où l'on voit.
 */
async function pendantQuIlMonte(o, ou) {
  const { t, lire, page } = o;
  /** Ouvre, puis rend le plus grand écart entre un bouton dessiné et sa vraie place, et l'endroit où l'on voit `vise`. */
  const ouvrir = (nom, vise) => lire(async ([quoi, cible]) => {
    const { session: s } = window.jeu;
    const image = () => new Promise((r) => requestAnimationFrame(r));
    s.ouvrir(null); s.construire.liste = null; s.version++;
    await image(); await image();
    const TIROIRS = {
      'Construire, les cases': () => s.ouvrirConstruire('maison'),
      'Construire, une liste': () => { s.ouvrirConstruire('maison'); s.construire.ouvrirCase(s.construire.sections().find((x) => x.id === 'maison').cases[0]); },
      Menu: () => s.ouvrir('menu'),
      'la carte du pays': () => s.ouvrir('carte'),
      // Sans personne de choisi, cette fiche se referme d'elle-même.
      'ses besoins': () => { s.changerOutil('agir'); s.recolte.ouvrirMenu({ personneId: 'joueur' }); s.ouvrir('recolte'); },
    };
    TIROIRS[quoi]();
    s.version++;
    const boutons = () => [...document.querySelectorAll('.tiroir button, .plein button')].filter((b) => b.offsetParent && b.getClientRects().length);
    let anims = [];
    for (let i = 0; i < 20 && !anims.length; i++) { await image(); anims = document.getAnimations().filter((x) => x.effect?.target?.querySelector?.('button') && x.effect.target.closest('.bas, .tiroir, .plein')); }
    for (const x of anims) { x.pause(); x.currentTime = 0; }
    const vus = boutons().map((b) => [b, b.getBoundingClientRect()]);
    const c = cible && document.querySelector(cible)?.getBoundingClientRect();
    for (const x of anims) x.finish();
    const ecart = Math.max(0, ...vus.map(([b, r]) => { const q = b.getBoundingClientRect(); return Math.hypot(q.x - r.x, q.y - r.y); }));
    return { boutons: vus.length, anims: anims.length, ecart: Math.round(ecart), vise: c ? { x: c.x + c.width / 2, y: c.y + c.height / 2 } : null };
  }, [nom, vise]);
  for (const nom of ['Construire, les cases', 'Construire, une liste', 'Menu', 'la carte du pays', 'ses besoins']) {
    const e = await ouvrir(nom);
    verifier(e.boutons && e.anims && e.ecart <= 10, `${ou}, ${nom} : dessiné à dix pixels de sa place au plus pendant qu’il paraît (${JSON.stringify(e)})`);
  }
  const { vise } = await ouvrir('Construire, les cases', '.sections-k > [data-cle*="dormir"], .sections-k > button:nth-of-type(3)');
  const attendu = await lire(([p]) => document.elementFromPoint(p.x, p.y)?.closest('.sections-k > button')?.textContent ?? null, [vise]);
  const page_ = await page.context().newCDPSession(page);
  await page_.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await t.poser(vise);
  await page_.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const apres = await lire(() => ({ liste: !!window.jeu.session.construire.liste, onglet: document.querySelector('.sections-k > [aria-pressed="true"]')?.textContent }));
  verifier(attendu && !apres.liste && apres.onglet === attendu, `${ou} : l’onglet s’ouvre là où on le voit (${attendu}, ${JSON.stringify(apres)})`);
  await lire(() => window.jeu.session.ouvrir(null));
}

/** Le tiroir de Construire au doigt : glisser passe à la section d'à côté, sans rien prendre ni poser ; après une pose, Retour rend les sections. */
async function glisserTiroir() {
  for (const [l, haut] of [[360, 780], [320, 568], [568, 320], [844, 390]]) {
    const o = await paysNeuf(l > haut ? 'paysage' : 'portrait', `glisser-${l}x${haut}`);
    const { page, t, m, lire, photo, autour, depart: d } = o;
    await page.setViewportSize({ width: l, height: haut });
    await o.attendre(500);
    const etat = () => lire(() => { const { session: s } = window.jeu; const g = document.querySelector('.place-k > *'); const b = document.querySelector('.sections-k > [aria-pressed="true"]')?.getBoundingClientRect(); const r = document.querySelector('.sections-k').getBoundingClientRect(); const p = document.querySelector('.place-k').getBoundingClientRect(); return { section: s.construire.section, liste: !!s.construire.liste, main: !!s.main || !!s.placement, choses: s.partie.etat.exterieurs.length + s.partie.etat.meubles.length, x: g?.scrollLeft ?? 0, reste: g ? g.scrollWidth - g.clientWidth - g.scrollLeft : 0, y: g?.scrollTop ?? 0, vue: !!b && b.left >= r.left - 1 && b.right <= r.right + 1, place: { x: p.x, y: p.y, l: p.width, h: p.height }, camera: JSON.stringify(s.camera.vue) }; });
    /** Glisse dans les cases, d'une part de leur largeur à l'autre ; `dy` : de combien il descend. */
    const glisser = async (de, a, dy = 0, pause) => { const { place: p } = await etat(); const y = p.y + p.h * 0.5; await t.glisser([{ x: p.x + p.l * de, y: y - dy / 2 }, { x: p.x + p.l * a, y: y + dy / 2 }], pause); await o.attendre(350); };
    await pendantQuIlMonte(o, `${l}x${haut}`);
    // D'où partent les cases quand on tourne une section, ou qu'elles reviennent : on le note à chaque fois.
    await lire(() => { window.ecarts = []; const { animate } = Element.prototype; Element.prototype.animate = function (images, ...reste) { if (this.closest('.place-k')) window.ecarts.push(Math.abs(new DOMMatrix(images[0].transform).e)); return animate.call(this, images, ...reste); }; });
    await t.main.section('recents');
    const ordre = await lire(() => window.jeu.session.construire.sections().map((x) => x.id));
    const debut = await etat();
    // Vers la droite de la rangée, jusqu'au bout, puis retour.
    for (const [sens, de, a, suite] of [[1, 0.8, 0.25, ordre], [-1, 0.25, 0.8, [...ordre].reverse()]]) {
      for (const [i, id] of suite.slice(1).entries()) {
        let e = await etat();
        verifier(e.section === suite[i], `${l}x${haut} : on est sur ${suite[i]} (${e.section})`);
        // Plus de cases que l'écran n'en montre : elles défilent d'abord, et la section ne change qu'au bout.
        for (let k = 0; k < 12 && (sens > 0 ? e.reste : e.x) > 1 && e.section === suite[i]; k++) { await glisser(de, a); const f = await etat(); verifier(f.section !== suite[i] || Math.abs(f.x - e.x) > 1, `${l}x${haut}, ${suite[i]} : les cases défilent`); e = f; }
        if (e.section === suite[i]) await glisser(de, a);
        e = await etat();
        verifier(e.section === id && e.vue && !e.liste && !e.main && e.choses === debut.choses && e.camera === debut.camera, `${l}x${haut} : glisser mène de ${suite[i]} à ${id}, sans rien prendre (${JSON.stringify(e)})`);
      }
      await glisser(de, a);
      verifier((await etat()).section === suite.at(-1), `${l}x${haut} : au bout, on y reste`);
    }
    // Court, ou en biais : rien ne tourne.
    await t.main.section('zones');
    await glisser(0.6, 0.6 - 26 / (await etat()).place.l);
    verifier((await etat()).section === 'zones' && !(await etat()).liste, `${l}x${haut} : un glissement court ne fait rien`);
    if (haut > l) { await glisser(0.6, 0.45, -70); verifier((await etat()).section === 'zones', `${l}x${haut} : en biais, on ne change pas de section`); await t.main.renoncer().catch(() => {}); await t.main.section('zones'); }
    let decale = 0;
    await glisser(0.75, 0.45, 0, async () => { decale = await lire(() => new DOMMatrix(getComputedStyle(document.querySelector('.place-k > *')).transform).e); await photo('sous-le-doigt'); });
    verifier(decale < -40, `${l}x${haut} : les cases suivent le doigt (${decale})`);
    const ecarts = await lire(() => window.ecarts);
    verifier(ecarts.length > 20 && Math.max(...ecarts) <= 10, `${l}x${haut} : les cases arrivent de dix pixels au plus (${ecarts.length} fois, ${Math.max(...ecarts)} px)`);
    // Toucher une case l'ouvre toujours ; la rangée des sections défile et se touche.
    await t.main.section('dormir');
    await t.main.clic('.case-k');
    verifier((await etat()).liste, `${l}x${haut} : toucher une case ouvre sa liste`);
    // Poser un arbre, puis le retour du téléphone : les sections, et non la liste ; encore, et l'on quitte Construire.
    await t.main.laCase('arbres', 'd-chene');
    await t.main.clic('.fort-k');
    await o.attendre(700);
    await lire((p) => { const { session: s } = window.jeu; s.placement.viser(p); s.version++; }, { x: d.x + 16, y: d.y + 14 });
    await o.attendre(200);
    await t.main.clic('.outils .terminer');
    await o.attendre(300);
    verifier((await etat()).choses === debut.choses + 1 && (await etat()).main, `${l}x${haut} : l’arbre est posé, le suivant est en main`);
    await page.goBack();
    await o.attendre(400);
    verifier(await lire(() => { const { session: s } = window.jeu; return s.tiroir === 'construire' && !s.construire.liste && s.construire.section === 'arbres' && !s.main; }), `${l}x${haut} : le retour rend les sections, sur Arbres`);
    await photo('apres-la-pose');
    await page.goBack();
    await o.attendre(400);
    verifier(await lire(() => window.jeu.session.visite), `${l}x${haut} : encore, et l’on quitte Construire`);
    await o.contexte.close();
    console.log(`Le tiroir se glisse et se quitte (${l}x${haut}).`);
  }
}

/** Le temps court pendant que l'on écrit ou que l'on enlève : l'arbre abattu ne revient pas, et l'heure ne recule jamais. */
async function pendant(vue) {
  const o = await paysNeuf(vue, 'pendant');
  const { page, t, m, lire, photo, autour, depart: d } = o;
  await o.garnir();
  const [arbre, panneau, pommier] = [{ x: d.x + 14, y: d.y + 12 }, { x: d.x + 18, y: d.y + 12 }, { x: d.x + 18, y: d.y + 16 }];
  await autour({ x: d.x + 17, y: d.y + 14 }, 6);
  for (const [type, p] of [['chene', arbre], ['panneau', panneau], ['pommier', pommier]]) {
    await lire(([x, q]) => { const { session: s } = window.jeu; s.placer({ genre: 'exterieur', type: x, modele: 0 }); s.placement.viser(q); s.batirIci(); s.finirEcriture(true); s.prendre(null); s.ouvrirConstruire(); }, [type, p]);
  }
  await t.bouton('Agir', '.outils');
  verifier(await o.passer(24 * 20, () => !window.jeu.session.partie.etat.simulation.chantiers.length), 'tout est posé');
  verifier(await lire(() => ['chene', 'panneau', 'pommier'].every((x) => window.jeu.session.partie.etat.exterieurs.some((e) => e.type === x))), 'le chêne, la pancarte et le pommier sont là');
  // Planté à l'instant, il ne donnerait aucune bûche (`src/donnees/croissance.ts`) : le chêne est là depuis longtemps, adulte.
  await lire(() => { const { partie } = window.jeu.session; const e = partie.etat; const id = e.exterieurs.find((x) => x.type === 'chene').id; partie.vivre({ ...e, simulation: { ...e.simulation, faits: e.simulation.faits.map(({ plante, ...f }) => (f.id === id || plante === undefined ? f : { ...f, plante })) } }); });
  const lu = () => lire(() => { const { exterieurs, horloge: h, simulation: s } = window.jeu.session.partie.etat; return { types: exterieurs.map((e) => e.type), minute: (h.jour ?? 0) * 1440 + h.heure * 60, pas: s.pas, recolte: s.bilan.recolte.bois ?? 0 }; });
  await lire(() => { const { partie } = window.jeu.session; partie.reglerHeure(7); });
  await autour({ x: d.x + 17, y: d.y + 14 }, 6);
  await t.derouler(await m(arbre.x, arbre.y));
  await t.cran('Couper');
  // Enlever un pommier, en vitesse rapide : l'heure est lue à chaque image.
  await t.main.section('decorer');
  await t.toucher(await m(pommier.x, pommier.y));
  await lire(() => { const { session: s } = window.jeu; s.partie.reglerVitesse(5); const l = (window.heures = []); const lire = () => { const { horloge: h, simulation: q } = s.partie.etat; l.push([(h.jour ?? 0) * 1440 + h.heure * 60, q.pas]); if (l.length < 400) requestAnimationFrame(lire); }; lire(); });
  await o.attendre(1200);
  await t.main.agir('Enlever');
  await o.attendre(1200);
  const recul = await lire(() => window.heures.flatMap((x, i, l) => (i && (x[0] < l[i - 1][0] - 1e-6 || x[1] < l[i - 1][1]) ? [[l[i - 1], x]] : [])));
  verifier(!(await lu()).types.includes('pommier'), 'le pommier est enlevé');
  verifier(!recul.length, `l’heure ne recule jamais (${JSON.stringify(recul)})`);
  await photo('pommier-enleve');
  // Écrire sur la pancarte pendant que l'arbre tombe.
  await t.main.section('decorer');
  await t.toucher(await m(panneau.x, panneau.y));
  await t.main.agir('Écrire');
  await page.locator('textarea:visible, input[type="text"]:visible').first().fill('Chez moi');
  const avant = await lu();
  verifier(await o.passer(24 * 6, () => !window.jeu.session.partie.etat.exterieurs.some((e) => e.type === 'chene')), 'l’arbre tombe pendant que l’on écrit');
  const tombe = await lu();
  verifier(tombe.recolte > avant.recolte, `son bois est rentré (${avant.recolte} puis ${tombe.recolte})`);
  await photo('ecrire-pendant-qu-il-tombe');
  await lire(() => window.jeu.session.finirEcriture(true));
  await o.attendre(300);
  const ecrit = await lu();
  verifier(!ecrit.types.includes('chene') && ecrit.recolte >= tombe.recolte && ecrit.minute >= tombe.minute, `l’arbre reste tombé (${JSON.stringify([tombe, ecrit])})`);
  verifier(await lire(() => window.jeu.session.partie.etat.exterieurs.find((e) => e.type === 'panneau').texte === 'Chez moi'), 'et le texte est écrit');
  await o.contexte.close();
  console.log(`Le temps court pendant un geste sans rien défaire (${vue}).`);
}

/** Bâtir : la hutte du panneau de départ, une petite maison tracée au mur, son devis, ses dix étapes, un lit, un foyer, et y dormir. */
async function chantier(vue) {
  const o = await paysNeuf(vue, 'chantier');
  const { page, t, m, lire, photo, autour, carte, depart: d } = o;
  await o.prendreHutte();
  await o.attendre(300);
  verifier(/Hutte de branches/.test(await o.bandeau()) && (await o.puces()) === 1, `le devis se lit avant de poser (${await o.bandeau()})`);
  const hutte = { x: d.x + 12, y: d.y + 12 };
  await autour(hutte);
  await photo('hutte-en-main');
  await o.poser(hutte);
  verifier((await o.huttes()) === 1, 'la hutte est posée');
  await t.bouton('Agir', '.outils');
  await autour(hutte);
  await t.derouler(await m(hutte.x, hutte.y));
  verifier(/Hutte de branches.*Y travailler.*Détails/.test(await t.crans()), `le chantier (${await t.crans()})`);
  // Ses matériaux en cases, le même compte que dans « Détails » ; ses actions n'ont que leur nom.
  const cases = await page.locator('.cases-crans > span').evaluateAll((l) => l.map((e) => [e.getAttribute('aria-label'), e.offsetHeight, e.scrollWidth <= e.clientWidth]));
  verifier(cases.length === 1 && /^Bois : (\d sur )?8, /.test(cases[0][0]) && cases[0][1] === 58 && cases[0][2], `une case par matériau (${JSON.stringify(cases)})`);
  verifier(await page.locator('.action-cran[data-cran="batir"], .action-cran[data-cran="priorite"], .action-cran[data-cran="abandonner"]').evaluateAll((l) => l.length === 3 && l.every((e) => e.offsetHeight === 38 && e.querySelector('.sous-cran').hidden)), 'trois lignes, le nom seulement');
  await photo('hutte-en-chantier');
  await t.cran('Détails');
  verifier(/8 bûches/.test(await carte()), `le devis se lit dans Détails (${await carte()})`);
  await photo('hutte-details');
  await lire(() => window.jeu.session.ouvrir(null));
  await o.attendre(300);
  await t.derouler(await m(hutte.x, hutte.y));
  await t.cran('Y travailler');
  verifier(await o.passer(96, () => !window.jeu.session.partie.etat.simulation.chantiers.length), 'la hutte est bâtie');
  await o.attendre(900);
  await photo('hutte-batie');
  await t.derouler(await m(hutte.x, hutte.y));
  verifier(/Hutte de branches.*Dormir/.test(await t.crans()), `la hutte bâtie (${await t.crans()})`);
  await t.aCote();
  // « Copier » la montre seulement : le temps passe, rien n'est livré ni payé ; « Retour » la retire.
  await t.main.section('ateliers');
  await t.toucher(await m(hutte.x, hutte.y));
  await t.main.agir('Copier');
  const quoi = () => lire(() => { const { exterieurs, simulation: s } = window.jeu.session.partie.etat; return JSON.stringify([exterieurs.length, s.chantiers.length, s.stocks.reduce((n, x) => n + (x.contenu.bois ?? 0), 0) >= window.boisAvant]); });
  await lire(() => { window.boisAvant = window.jeu.session.partie.etat.simulation.stocks.reduce((n, x) => n + (x.contenu.bois ?? 0), 0); });
  const avantCopie = await quoi();
  verifier(/\| Copie .*8/.test(await o.bandeau()), `la copie dit son prix (${await o.bandeau()})`);
  await photo('copie-en-main');
  await o.passer(30);
  verifier((await quoi()) === avantCopie && await page.locator('.outils .terminer', { hasText: 'Bâtir' }).isVisible(), `trente heures plus tard, rien n’est commandé (${avantCopie} puis ${await quoi()})`);
  await t.main.clic('.outils .revenir');
  verifier((await o.huttes()) === 1 && (await quoi()) === avantCopie, '« Retour » : rien n’a bougé');
  await t.main.barre();
  // Un plan tout fait dit son prix avant d’être posé.
  await t.main.laCase('maison', 'Maison');
  await o.attendre(700);
  verifier(/caravane|jours? environ/.test(await carte()), `le prix des plans (${(await carte()).slice(0, 300)})`);
  await photo('plans');
  await t.main.clic('.fort-k');
  await o.attendre(300);
  verifier(/en pièces.*Murs : 14 sur 16 m.*Fenêtres : 2 sur 2/.test(await o.bandeau()) && !(await page.locator('.vie').isVisible()), `le plan en main (${await o.bandeau()})`);
  await photo('plan-en-main');
  await t.main.renoncer();
  await o.attendre(300);

  // Les cartes du tiroir : le prix, et si l'on sait faire.
  await t.main.laCase('dormir', 'lit');
  await o.attendre(300);
  const etats = await lire(() => [...document.querySelectorAll('.rang-k')].map((r) => [r.querySelector('.point-k').className, r.querySelector('.ligne-k').getAttribute('aria-label')]));
  verifier(etats.length > 1 && etats.every(([p, dit]) => (/p-tout/.test(p) ? /tu as tout|Dans ta caravane/ : /p-(partie|rien)/).test(/p-tout/.test(p) ? dit : p)), `possible ou non se lit dans la liste, et se dit (${JSON.stringify(etats)})`);
  await photo('meubles');

  // Une petite maison de quatre mètres sur trois et demi, à l'écart de la caravane. C'est elle qui sert de repère : `depart` est lu quand le personnage
  // marche déjà, et selon la machine un coin tombait sur la caravane. Refusé, il laissait un triangle, dont la porte était au « milieu ».
  await o.garnir();
  await t.main.section('maison');
  const caravane = await lire(() => { const e = window.jeu.session.partie.etat; const { x, y } = e.exterieurs.find((q) => q.id === e.simulation.caravane.objetId); return { x, y }; });
  const [x0, y0] = [caravane.x + 1.5, caravane.y - 5.5];
  const [x1, y1] = [x0 + 4, y0 + 3.5];
  const centre = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
  await autour(centre, 6);
  await t.main.matiere('Mur');
  await photo('murs-au-choix');
  const coins = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  for (const [i, [x, y]] of coins.entries()) {
    await t.toucher(await m(x, y));
    // Le prix se lit dès le premier mur, et grandit avec le tracé.
    if (i === 1) verifier(/Ces murs/.test(await o.bandeau()), `le prix d’un mur (${await o.bandeau()})`);
    if (i > 1) verifier(/Fermée ici, \d+ m² : environ \d+ jours de travail/.test(await o.bandeau()), `le prix si l’on ferme (${await o.bandeau()})`);
    // Les quatre coins sont pris : une maison entière, pas un triangle.
    if (i === 3) verifier(/Fermée ici, 14 m²/.test(await o.bandeau()), `quatre murs, quatorze mètres carrés (${await o.bandeau()} ; ${await lire(() => window.jeu.session.message?.texte ?? '')})`);
  }
  await photo('devis-en-tracant');
  // Le temps relancé par son bouton, un jour sans « Bâtir » : ni chantier ni livraison ; la barre propose encore « Bâtir ».
  if (vue === 'portrait') {
    await t.toucher(await m(x0, y0));
    verifier(/touche Bâtir/.test(await lire(() => window.jeu.session.message?.texte ?? '')), 'la phrase et la barre disent la même chose');
    if (await page.locator('.outils button', { hasText: 'Plus tard' }).count()) await t.bouton('Plus tard', '.outils');
    const reserve = () => lire(() => JSON.stringify(window.jeu.session.partie.etat.simulation.chantiers));
    const avantTemps = await reserve();
    await t.bouton('Pause', '.haut');
    await o.passer(24);
    verifier((await reserve()) === avantTemps && await page.locator('.outils .terminer', { hasText: 'Bâtir' }).isVisible(), 'un jour plus tard, rien n’est commandé');
    await t.main.clic('.outils .revenir');
    verifier(!(await t.etat()).maisons.length && !(await t.etat()).enceintes?.length && (await reserve()) === avantTemps, 'effacé, il n’en reste rien');
    // Refaire le rend tel qu'il était : à bâtir, et toujours rien de commandé.
    await t.bouton('Refaire', '.haut');
    await o.attendre(300);
    verifier((await t.etat()).maisons.length === 1 && await page.locator('.outils .terminer', { hasText: 'Bâtir' }).isEnabled(), 'Refaire rend un tracé à bâtir');
    await photo('trace-refait');
    // Un tracé n'est pas un travail en cours : Royaume n'en dit rien.
    await lire(() => window.jeu.session.ouvrirRoyaume('Aujourd’hui'));
    await o.attendre(600);
    verifier(!(await page.locator('.royaume [data-cle^="ouvrage/"]').count()), 'aucun tracé parmi les travaux en cours');
    await photo('aujourdhui-pendant-un-trace');
    await taper(o, '.royaume .retour');
    await o.attendre(400);
    verifier(await lire(() => window.jeu.session.partie.enTrace), 'le tracé est toujours là');
    await lire(() => window.jeu.session.partie.reglerVitesse(1));
    await o.passer(48);
    verifier((await reserve()) === avantTemps, 'deux jours après Refaire, rien n’est commandé');
    // Le retour du téléphone, sur une maison entière : on demande d'abord ; toucher la carte y renonce, sans ajouter de coin.
    const question = page.locator('.question-terrain');
    await page.goBack();
    await o.attendre(300);
    verifier(/Retirer ce tracé/.test(await question.innerText()) && (await t.etat()).maisons.length === 1, 'le retour demande avant de retirer une maison');
    await photo('retirer-ce-trace');
    const pas = await lire(() => window.jeu.session.partie.pas);
    await t.poser(await m(centre.x, centre.y - 4));
    verifier(!(await question.isVisible()) && (await lire(() => window.jeu.session.partie.pas)) === pas && (await t.etat()).maisons.length === 1, 'toucher la carte y renonce, et rien d’autre');
    await page.goBack();
    await o.attendre(300);
    await taper(o, '.question-terrain .oui-cran');
    verifier(!(await t.etat()).maisons.length && !(await t.etat()).enceintes?.length, 'effacé de nouveau');
    // La page fermée au milieu d'un tracé : il est perdu, et on le dit en revenant.
    for (const [x, y] of coins.slice(0, 3)) { if (!(await lire(() => window.jeu.session.main))) { await t.main.section('maison'); await autour(centre, 6); await t.main.matiere('Mur'); } await t.toucher(await m(x, y)); }
    await o.recharger();
    verifier(/Tu avais un tracé en cours/.test((await page.locator('.bandeau').allInnerTexts()).join()), 'le tracé perdu se dit');
    await photo('trace-perdu');
    await page.locator('.bandeau button', { hasText: 'D’accord' }).click();
    await autour(centre, 6);
    await t.main.section('maison');
    await t.main.matiere('Mur');
    await lire(() => window.jeu.session.partie.reglerVitesse(0));
    await t.main.section('maison');
    await autour(centre, 6);
    await t.main.matiere('Mur');
    for (const [x, y] of coins) await t.toucher(await m(x, y));
  }
  await t.toucher(await m(x0, y0));
  verifier((await t.etat()).maisons.length === 1, 'la maison est tracée');
  verifier(/Cette maison : environ/.test(await o.bandeau()), `le prix reste une fois fermée (${await o.bandeau()})`);
  // Le bandeau est entier, et la bulle dessous : ni coupé en haut, ni l'un sur l'autre.
  { await o.attendre(300); const c = await page.locator('.consigne').boundingBox(); const b = await lire(() => { const e = document.querySelector('.bulle.visible'); if (!e?.offsetParent) return null; const { x, y, width, height } = e.getBoundingClientRect(); return { x, y, width, height }; }); await photo('maison-tracee'); verifier(c.y >= 0 && (!b || b.y >= c.y + c.height - 1 || b.y + b.height <= c.y || b.x + b.width <= c.x || b.x >= c.x + c.width), `le bandeau de la maison tracée est entier, la bulle à côté (${JSON.stringify([c, b])})`); }
  await t.bouton('Ajouter', '.outils');
  await t.main.finir();
  verifier(!/touche Bâtir/.test(await lire(() => window.jeu.session.message?.texte ?? '')), 'bâtie, la bulle ne demande plus de toucher Bâtir');
  await t.main.section('maison');
  await t.toucher(await m(centre.x, centre.y));
  await o.attendre(300);
  verifier(/Cette maison/.test(await o.bandeau()) && (await o.puces()) >= 3, `le devis de la maison (${await o.bandeau()})`);
  await photo('devis-maison');
  // Pas de croix : on touche à côté, ou Échap, ou le retour du téléphone.
  const ouvert = () => page.locator('.modif-k').isVisible();
  for (const [nom, geste] of [['à côté', async () => t.toucher(await m(centre.x + 1.5, centre.y - 3.5))], ['Échap', () => page.keyboard.press('Escape')], ['le retour', () => page.goBack()]]) {
    if (!(await ouvert())) { await t.main.section('maison'); await t.toucher(await m(centre.x, centre.y)); await o.attendre(300); }
    verifier(await ouvert() && !(await page.locator('.modif-k .tete-m [aria-label="Fermer"]').count()), 'le petit menu est là, sans croix');
    await geste();
    await o.attendre(300);
    verifier(!(await ouvert()) && await lire(() => !window.jeu.session.visite), `${nom} le ferme, et l’on reste en Construire`);
  }
  await t.main.section('maison');
  await t.toucher(await m(centre.x, centre.y));
  await o.attendre(300);
  // Même sur le plus bas des téléphones couchés, son petit menu est entier, sans couvrir le bandeau ni le prix.
  const taille = page.viewportSize();
  for (const [l, haut] of o.ordi ? [] : [[568, 320], [320, 568]]) {
    await page.setViewportSize({ width: l, height: haut });
    await o.attendre(500);
    for (const quoi of ['maison', 'mur']) {
    if (quoi === 'mur') { await autour(centre, 6); await t.toucher(await m((x0 + x1) / 2, y1)); await o.attendre(500); verifier(/^Murs? de /.test(await page.locator('.modif-k .tete-m b').first().innerText()), `le menu du mur (${await page.locator('.modif-k').innerText()})`); }
    const gene = await lire(() => { const m = document.querySelector('.modif-k').getBoundingClientRect(); return [...(m.top < 0 || m.left < 0 || m.right > innerWidth || m.bottom > innerHeight ? ['écran'] : []), ...['.consigne', '.ligne-prix-k'].filter((x) => { const e = document.querySelector(x); const r = e?.offsetParent && e.getBoundingClientRect(); return r && r.width && m.left < r.right && r.left < m.right && m.top < r.bottom && r.top < m.bottom; })]; });
    await photo(`petit-menu-${quoi}-${l}x${haut}`);
    verifier(!gene.length, `le petit menu (${quoi}) à ${l} × ${haut} (${gene})`);
    }
    await t.main.section('maison');
    await autour(centre, 6);
    await t.toucher(await m(centre.x, centre.y));
    await o.attendre(300);
  }
  await page.setViewportSize(taille);
  await o.attendre(400);
  await t.bouton('Agir', '.outils');
  await autour(centre, 6);
  await t.derouler(await m(centre.x, centre.y));
  verifier(/Étape 1 sur 10.*Aller ici/.test(await t.crans()), `étape un sur dix (${await t.crans()})`);
  await photo('maison-etape-1');
  await t.cran('Mettre en priorité');
  for (const [k, nom] of [[4, 'murs'], [6, 'toit']]) {
    const suite = ['piquets', 'fondations', 'murs_bas', 'murs', 'charpente', 'toit_bas', 'toit', 'portes', 'fenetres', 'sols'].slice(k - 1);
    verifier(await o.passer(24 * 30, `() => { const c = window.jeu.session.partie.etat.simulation.chantiers.find((x) => x.genre === 'maison'); return !c || ${JSON.stringify(suite)}.includes(c.etape); }`), `la maison monte (${nom})`);
    await o.attendre(1200);
    await photo(`maison-${nom}`);
  }
  // Un lit et un foyer dedans : ils attendent le toit.
  await lire(() => window.jeu.session.ouvrir(null));
  await o.attendre(300);
  await t.main.section('dormir');
  await t.main.modele('Paillasse');
  await o.attendre(300);
  await autour(centre, 5);
  await o.poser({ x: x0 + 0.9, y: centre.y });
  // « Terminer » a rendu le tiroir.
  if (!(await page.locator('.tiroir').isVisible())) await t.main.section('dormir');
  await t.main.modele('Foyer');
  await o.attendre(300);
  await o.poser({ x: x1 - 0.9, y: centre.y - 0.6 });
  verifier((await t.etat()).meubles.length === 2, 'un lit et un foyer');
  await photo('lit-et-foyer');
  await t.bouton('Agir', '.outils');
  verifier(await o.passer(24 * 40, () => !window.jeu.session.partie.etat.simulation.chantiers.length), 'la maison, le lit et le foyer sont finis');
  await autour(centre, 6);
  await photo('maison-finie');
  // Bâtie, elle ne se démolit pas d’un seul toucher : « Oui » d’abord ; retoucher « Démolir » y renonce ; Annuler la rend.
  await t.main.section('maison');
  await t.toucher(await m(centre.x, centre.y));
  await t.main.agir('Démolir');
  await o.attendre(300);
  const demande = page.locator('.modif-k .question-cran');
  const combien = async () => (await t.etat()).maisons.length;
  verifier(/Démolir cette maison \?.*six heures.*moitié/s.test((await demande.innerText()).replace(/\u00a0/g, ' ')) && (await combien()) === 1, `« Oui » avant de démolir (${await demande.innerText()})`);
  const place = await demande.locator('.oui-cran').evaluate((e) => { const r = e.getBoundingClientRect(); return r.height >= 32 && r.top >= 0 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); });
  verifier(place, '« Oui » se voit et se touche');
  await photo('demolir-oui');
  // La question ne couvre ni le bandeau ni le prix, même sur un petit écran, et même pour un mur.
  if (!o.ordi) {
    const avant = page.viewportSize();
    for (const [l, haut] of [[568, 320], [320, 568]]) {
      await page.setViewportSize({ width: l, height: haut });
      for (const quoi of ['maison', 'mur']) {
        await t.main.section('maison');
        await autour(centre, 3);
        await t.toucher(quoi === 'mur' ? await m(x0 + 1, y1) : await m(centre.x + 0.2, centre.y + 1));
        for (const question of [false, true]) {
          if (question) await t.main.agir('Démolir');
          await o.attendre(400);
          const gene = await lire(() => { const q = document.querySelector('.modif-k').getBoundingClientRect(); return [...(q.top < 0 || q.left < 0 || q.right > innerWidth || q.bottom > innerHeight ? ['écran'] : []), ...['.consigne', '.ligne-prix-k'].filter((x) => { const e = document.querySelector(x); const r = e?.offsetParent && e.getBoundingClientRect(); return r && r.width && q.left < r.right && r.left < q.right && q.top < r.bottom && r.top < q.bottom; })]; });
          await photo(`${quoi}-${question ? 'oui' : 'menu'}-${l}x${haut}`);
          verifier(!gene.length, `${quoi}, ${question ? 'avec la question, ' : ''}à ${l} × ${haut} (${gene})`);
        }
      }
    }
    await page.setViewportSize(avant);
    await t.main.section('maison');
    await autour(centre, 6);
    await t.toucher(await m(centre.x, centre.y));
    await t.main.agir('Démolir');
    await o.attendre(300);
  }
  await t.main.agir('Démolir');
  verifier(!(await demande.count()) && (await combien()) === 1, 'retoucher « Démolir » y renonce');
  await o.attendre(500);
  await t.main.agir('Démolir');
  await o.attendre(500);
  await taper(o, '.modif-k .oui-cran');
  verifier((await combien()) === 0, '« Oui » : la maison est démolie');
  await lire(() => window.jeu.session.annuler());
  verifier((await combien()) === 1, 'Annuler la rend');
  await t.bouton('Agir', '.outils');
  await autour(centre, 6);

  // Y dormir, la nuit venue.
  const vise = await m(centre.x, centre.y);
  await t.toucher(vise);
  // Raté de temps en temps, sans que l'on sache encore pourquoi : dire ce qui a répondu à la place du toit.
  const reponse = await lire(([c, p]) => { const s = window.jeu.session; const e = s.partie.etat; return JSON.stringify({ toits: s.toits.size, vise: p, milieu: s.camera.versEcran(c), vue: s.camera.vue, outil: s.outil, tiroir: s.tiroir, menu: s.roulette.ouverte, message: s.message?.texte, cible: s.recolte.cible, portes: e.portes, gens: e.simulation.personnes.map((q) => [q.id, q.x, q.y]), centre: c }); }, [centre, vise]);
  verifier(await lire(() => window.jeu.session.toits.size === 1), `finie, la maison ouvre son toit (${reponse})`);
  await o.passer(24, () => window.jeu.session.partie.etat.horloge.heure > 17 && window.jeu.session.partie.etat.horloge.heure < 19 && window.jeu.session.partie.etat.simulation.personnes[0].besoins.sommeil > 0.3);
  await t.derouler(await m(x1 - 0.9, centre.y - 0.6));
  verifier(/Foyer.*Y mettre du bois/.test(await t.crans()), `le foyer (${await t.crans()})`);
  await photo('foyer');
  await t.aCote();
  await t.derouler(await m(x0 + 0.9, centre.y));
  await t.cran('Dormir');
  await o.passer(2, () => window.jeu.session.partie.etat.simulation.personnes[0].activite.etape === 'faire' && !!window.jeu.session.partie.etat.simulation.personnes[0].activite.meubleId);
  verifier(await lire(() => window.jeu.session.partie.etat.simulation.personnes[0].activite.genre === 'dormir'), 'il dort dans son lit');
  await o.attendre(600);
  await photo('il-dort');
  // Sa carte à lui.
  await lire(() => window.jeu.session.ouvrir(null));
  await o.attendre(300);
  await (o.ordi ? page.locator('.vie').click() : page.locator('.vie').tap());
  await o.attendre(400);
  verifier(await page.locator('.carte-file[aria-label="Ce que je fais"]').isVisible(), 'la carte « Ce que je fais »');
  await photo('ce-que-je-fais');
  await page.locator('.carte-file [data-cle="file/besoins"]').click();
  await o.attendre(400);
  verifier(/Humeur Repas Eau Fatigue Chaleur Santé/.test(await carte()), `ses jauges (${await carte()})`);
  await photo('ses-jauges');
  await lire(() => { window.jeu.session.ouvrir(null); window.jeu.session.partie.reglerVitesse(0); });
  const range = await o.garde();
  await o.recharger();
  verifier((await o.garde()) === range, 'tout est retrouvé');
  await o.contexte.close();
  console.log(`On bâtit, on meuble et on dort chez soi (${vue}).`);
}

// ───────────── Où seront les portes et les fenêtres d'un chantier ─────────────

let ouvreurs = null;
/** Le joueur et sa bête menée (`src/jeu/banc/longe.ts`). */
let mene = null;
async function preparerLonge() {
  if (mene) return mene;
  const v = await createServer({ logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
  const [M, c, L] = await Promise.all(['/src/modele/index.ts', '/src/carte/index.ts', '/src/jeu/banc/longe.ts'].map((x) => v.ssrLoadModule(x)));
  M.brancherCarte(c.generateur, c.climatPour);
  mene = Object.fromEntries(['ane', 'cheval'].map((q) => { const { e } = L.betesMenees(q); return [q, { texte: JSON.stringify({ nom: 'Clairval', partie: M.serialiser(e) }), arret: L.arretes(e), toits: e.maisons.map((m) => { const p = M.contoursMonde(m).flat(); const [x, y] = [p.map((c) => c.x), p.map((c) => c.y)]; return { x0: Math.min(...x) - 3, y0: Math.min(...y) - 3, x1: Math.max(...x) + 3, y1: Math.max(...y) + 3 }; }) }]; }));
  await v.close();
  return mene;
}
/** La corde de la bête que l'on mène va de la main au licol, d'un seul tenant : en marche, à l'arrêt, dans les virages, de près et de loin, à deux vitesses. */
async function longe(vue) {
  const textes = await preparerLonge();
  for (const [bete, licol] of [['ane', 0.98], ['cheval', 1.3]]) {
    const o = await paysNeuf(vue, `longe-${bete}`, undefined, textes[bete].texte);
    const { page, lire, photo } = o;
    await page.addStyleTag({ content: 'body.sans-barres * { visibility: hidden !important; transition: none !important; } body.sans-barres canvas.scene { visibility: visible !important; }' });
    // À chaque image : ce qui est montré du meneur, de sa bête et de la corde. Rien de haut autour d'eux quand on regarde : une roue de chariot, le bord d'un toit les cacheraient.
    await lire(() => {
      const { foule } = window.jeu.moteur;
      const suivre = foule.suivre;
      window.corde = { vues: [], temps: [], sans: false };
      foule.suivre = function (...a) {
        if (window.corde.sans) a[11] = a[11].filter((f) => !f.id.startsWith('corde/'));
        const debut = performance.now();
        suivre.apply(this, a);
        window.corde.temps.push(performance.now() - debut);
        const [j, b, c] = [this.vus.find((v) => v.id === 'joueur'), this.vus.find((v) => v.id.startsWith('bete/')), this.vus.find((v) => v.id.startsWith('corde/'))];
        const g = a[0].find((q) => q.id === 'joueur');
        const m = window.jeu.session.partie.etat.simulation.personnes[0].mene;
        window.corde.derniere = { sans: window.corde.sans, menee: m?.avec === 'bat', pose: g?.dessin.pose, dir: g?.dessin.angle ?? 0, j: j && { x: j.x, y: j.y }, b: b && { x: b.x, y: b.y, a: b.angle + b.attitude.angle }, c: c && { x: c.x, y: c.y, a: c.angle + c.attitude.angle, l: (Number(c.attitude.nom.split('|')[2]) * c.figure.demi) / c.attitude.de.demi } };
        window.corde.vues.push(window.corde.derniere);
      };
    });
    const suivre = (d) => lire((k) => { const { x, y } = window.corde.derniere?.j ?? window.jeu.session.partie.etat.simulation.personnes[0]; window.jeu.session.camera.recadrer({ x0: x - k, y0: y - k, x1: x + k, y1: y + k }, { marge: 0, anime: false }); }, d);
    const vitesse = (v) => lire((n) => window.jeu.session.partie.reglerVitesse(n), v);
    const image = async () => {
      await lire(() => document.body.classList.add('sans-barres'));
      await o.attendre(200);
      const b = (await page.screenshot()).toString('base64');
      await lire(() => document.body.classList.remove('sans-barres'));
      return b;
    };
    await suivre(10);
    await vitesse(3);
    await page.waitForFunction(() => window.corde.derniere?.menee && window.corde.derniere.c, null, { timeout: 90000 });
    let n = 0;
    for (const [nom, quoi, v, d] of [['marche', 'mener_bete', 1, 3.5], ['marche-vite', 'mener_bete', 3, 6], ['marche-de-loin', 'mener_bete', 1, 12], ['arret', '', 1, 3.5]]) {
      await vitesse(v);
      for (let k = 0; k < 6; k++) { await suivre(d + 3); await o.attendre(400); }
      if (!quoi) {
        await lire(([simulation, horloge]) => { const { session: s } = window.jeu; s.partie.remplacer({ ...s.partie.etat, simulation, horloge: { ...horloge, vitesse: 0 } }); s.version++; }, [textes[bete].arret.simulation, textes[bete].arret.horloge]);
        await o.autour(textes[bete].arret.simulation.personnes[0], d);
      }
      await page.waitForFunction(([p, toits]) => { const q = window.corde.derniere; const oui = q.menee && q.j && q.b && q.c && (p ? q.pose === p : q.pose !== 'mener_bete') && !window.jeu.session.partie.etat.exterieurs.some((e) => Math.hypot(e.x - q.c.x, e.y - q.c.y) < 5) && Math.hypot(q.c.x + Math.cos(q.c.a) * q.c.l / 2 - q.j.x, q.c.y + Math.sin(q.c.a) * q.c.l / 2 - q.j.y) > 0.8 && !toits.some((t) => q.c.x > t.x0 && q.c.x < t.x1 && q.c.y > t.y0 && q.c.y < t.y1); if (oui) window.jeu.session.partie.reglerVitesse(0); return oui; }, [quoi, textes[bete].toits], { timeout: 60000, polling: 'raf' });
      await suivre(d);
      await o.attendre(900);
      await photo(nom);
      const avec = await image();
      const { c, j, b } = await lire(() => window.corde.derniere);
      await lire(() => { window.corde.sans = true; window.jeu.session.version++; });
      await page.waitForFunction(() => !window.corde.derniere.c, null, { timeout: 10000 });
      verifier(c && Math.hypot(b.x + Math.cos(b.a) * licol - (c.x + Math.cos(c.a) * c.l / 2), b.y + Math.sin(b.a) * licol - (c.y + Math.sin(c.a) * c.l / 2)) < 0.45, `${bete}, ${nom} : la corde finit au licol`);
      verifier(Math.hypot(j.x - (c.x - Math.cos(c.a) * c.l / 2), j.y - (c.y - Math.sin(c.a) * c.l / 2)) < 0.75, `${bete}, ${nom} : elle part de sa main`);
      // Ce que la corde ajoute à l'écran, tranche par tranche, de la main au licol. Contre lui, son corps la cache : on juge ce qui en sort.
      const comparer = (sans) => lire(async ([images, q]) => {
        const [x, y] = await Promise.all(images.map(async (data) => {
          const m = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
          const t = new OffscreenCanvas(m.width, m.height).getContext('2d');
          t.drawImage(m, 0, 0);
          return t.getImageData(0, 0, m.width, m.height);
        }));
        const k = x.width / innerWidth;
        return Array.from({ length: 20 }, (_, i) => {
          let fort = 0;
          for (let r = 0; r < 4; r++) for (let w = -45; w <= 45; w++) {
            const [u, h] = [(((i + r / 4) / 20) - 0.5) * q.l, w / 100];
            const p = window.jeu.session.camera.versEcran({ x: q.x + Math.cos(q.a) * u - Math.sin(q.a) * h, y: q.y + Math.sin(q.a) * u + Math.cos(q.a) * h });
            const n = (Math.round(p.y * k) * x.width + Math.round(p.x * k)) * 4;
            fort = Math.max(fort, Math.abs(x.data[n] - y.data[n]) + Math.abs(x.data[n + 1] - y.data[n + 1]) + Math.abs(x.data[n + 2] - y.data[n + 2]));
          }
          return fort;
        });
      }, [[avec, sans], c]);
      const sortDeLui = (q, i) => { const u = ((i + 0.5) / 20 - 0.5) * c.l; return Math.hypot(c.x + Math.cos(c.a) * u - j.x, c.y + Math.sin(c.a) * u - j.y) > 0.6; };
      // Une machine chargée tarde à repeindre sans elle : on regarde à nouveau, cinq secondes au plus. Une corde coupée le reste.
      let [tranches, sorties] = [[], []];
      for (let k = 0; k < 10; k++) {
        await o.attendre(500);
        tranches = await comparer(await image());
        sorties = tranches.filter(sortDeLui);
        if (sorties.length >= 4 && sorties.every((q) => q > 24)) break;
      }
      await lire(() => { window.corde.sans = false; window.jeu.session.version++; });
      if (process.env.ESSAI_MESURES) console.log(bete, vue, nom, c.l, tranches.join(' '));
      verifier(sorties.length >= 4 && sorties.every((q) => q > 24), `${bete}, ${nom} : la corde se voit sans coupure jusqu’au licol (${tranches.join(' ')})`);
      n++;
    }
    // Pendant qu'ils vont et viennent, aucune image sans corde tant qu'elle est près de lui, ni corde tendue vers une bête restée à l'entrée d'une cour, où elle l'attend.
    const vues = await lire(() => { const l = window.corde.vues.filter((q) => q.menee && q.j && q.b && !q.sans); const d = (q) => Math.hypot(q.j.x - q.b.x, q.j.y - q.b.y); return { n: l.filter((q) => q.c).length, sans: l.filter((q) => !q.c && d(q) < 2.3).length, loin: Math.max(...l.filter((q) => q.c).map(d)), temps: window.corde.temps.sort((a, b) => a - b) }; });
    if (process.env.ESSAI_MESURES) console.log(bete, vue, vues.n, 'images,', vues.sans, 'sans corde, au plus', vues.loin.toFixed(2), 'm ; suivi médian', vues.temps[vues.temps.length >> 1].toFixed(2), 'ms, 95 %', vues.temps[Math.floor(vues.temps.length * 0.95)].toFixed(2));
    verifier(vues.n > 60 && vues.loin < (bete === 'ane' ? 2.6 : 3.2), `${bete} : à la corde, la bête suit de près (${vues.loin.toFixed(2)} m, ${vues.n} images)`);
    verifier(n === 4 && vues.sans <= 8, `${bete} : la corde ne manque sur presque aucune image (${vues.sans} sur ${vues.n})`);
    await o.contexte.close();
  }
  console.log(`La longe : de la main au licol, en marche, à l’arrêt et de loin, pour l’âne et le cheval (${vue}).`);
}
/** Trois maisons arrêtées à chaque étape, puis une rallonge (`src/jeu/banc/ouvertures.ts`). */
async function preparerOuvertures() {
  if (ouvreurs) return ouvreurs;
  const v = await createServer({ logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
  const [M, c, O] = await Promise.all(['/src/modele/index.ts', '/src/carte/index.ts', '/src/jeu/banc/ouvertures.ts'].map((x) => v.ssrLoadModule(x)));
  M.brancherCarte(c.generateur, c.climatPour);
  const d = O.maisonsEnChantier();
  ouvreurs = { d, texte: JSON.stringify({ nom: 'Clairval', partie: M.serialiser(d.etats.trace) }), baies: Object.fromEntries(Object.entries(d.etats).map(([k, e]) => [k, e.maisons.flatMap(O.aOuvrir)])) };
  await v.close();
  return ouvreurs;
}
/** Du tracé au toit, chaque porte et chaque fenêtre à venir se distingue de son mur, et l'une de l'autre : de jour, le soir, la nuit, sous la neige, de près et de loin. */
async function ouvertures(vue) {
  const { d, texte, baies } = await preparerOuvertures();
  const o = await paysNeuf(vue, 'ouvertures', undefined, texte);
  const { page, lire, photo } = o;
  const ECART = 20;
  let moindre = [Infinity, ''];
  await page.addStyleTag({ content: 'body.sans-barres * { visibility: hidden !important; transition: none !important; } body.sans-barres canvas.scene { visibility: visible !important; }' });
  const montrer = async (etat, heure, jour, ou, demi) => {
    const e = d.etats[etat];
    await lire(([maisons, simulation, h, j]) => { const { session: s } = window.jeu; const x = s.partie.etat; s.partie.remplacer({ ...x, maisons, simulation: { ...simulation, pas: j * 1440 + Math.round(h * 60) }, horloge: { ...x.horloge, jour: j, heure: h, vitesse: 0 } }); s.version++; }, [e.maisons, e.simulation, heure, jour]);
    await o.autour(d[ou], demi);
  };
  /** Sur une machine lente, le moteur se dit prêt le temps d'une image alors que le chantier attend encore d'être repeint : on attend qu'il le reste. */
  const pose = async (nom) => {
    await o.t.net(nom);
    const tenu = await lire(async () => {
      const debut = performance.now();
      for (let depuis = debut; performance.now() - debut < 30000;) {
        await new Promise((r) => requestAnimationFrame(r));
        if (!window.jeu.moteur.pret()) depuis = performance.now();
        else if (performance.now() - depuis > 800) return true;
      }
      return false;
    });
    verifier(tenu, `${nom} : le dessin se pose`);
  };
  // Sans les barres ni les bulles : un message qui passe cacherait une fenêtre.
  const image = async () => {
    await lire(() => document.body.classList.add('sans-barres'));
    const b = (await page.screenshot()).toString('base64');
    await lire(() => document.body.classList.remove('sans-barres'));
    return b;
  };
  /** Ce qui change d'une image à l'autre dans chacun de ces rectangles du monde : écart moyen des couleurs. Hors de l'écran : ignoré. */
  const comparer = (l, a0, b0) => lire(async ([rects, ...images]) => {
    const [a, b] = await Promise.all(images.map(async (data) => {
      const m = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
      const c = new OffscreenCanvas(m.width, m.height).getContext('2d');
      c.drawImage(m, 0, 0);
      return { k: m.width / innerWidth, d: c.getImageData(0, 0, m.width, m.height) };
    }));
    return rects.flatMap(({ type, f }) => {
      let somme = 0;
      for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) {
        const [u, w] = [(i + 0.5) / 16, (j + 0.5) / 16];
        const q = window.jeu.session.camera.versEcran({ x: f[0].x + (f[1].x - f[0].x) * u + (f[3].x - f[0].x) * w, y: f[0].y + (f[1].y - f[0].y) * u + (f[3].y - f[0].y) * w });
        if (q.x < 2 || q.y < 2 || q.x > innerWidth - 2 || q.y > innerHeight - 2) return [];
        const p = (Math.round(q.y * a.k) * a.d.width + Math.round(q.x * a.k)) * 4;
        somme += Math.hypot(...[0, 1, 2].map((n) => a.d.data[p + n] - b.d.data[p + n]));
      }
      return [{ type, ecart: somme / 256 }];
    });
  }, [l, a0, b0]);
  const regarder = async (nom, etat, heure, jour, ou, demi) => {
    await montrer(etat, heure, jour, ou, demi);
    await pose(nom);
    await photo(nom);
    // La même scène, puis la même encore sans une seule ouverture : ce qui change là où une porte ou une fenêtre s'annonce, c'est ce que l'on voit d'elle.
    const avec = await image();
    await lire(() => { const { session: s } = window.jeu; const x = s.partie.etat; s.partie.remplacer({ ...x, maisons: x.maisons.map((m) => ({ ...m, ouvertures: [] })) }); s.version++; });
    await o.attendre(250);
    await pose(`${nom}, sans ouvertures`);
    const sans = await image();
    const murs = !['trace', 'fondations'].includes(etat);
    const liste = baies[etat].filter((q) => !q.dedans && (ou !== 'annexe' || (q.x > d.annexe.x - 0.8 && q.x < d.annexe.x + 3))).flatMap((q) => ((murs ? q.terre : q.piquets) ? [{ type: q.type, f: murs ? q.terre : q.piquets }] : []));
    const vues = await comparer(liste, avec, sans);
    for (const t of ['porte', 'fenetre']) {
      const l = vues.filter((q) => q.type === t);
      verifier(l.length, `${nom} : une ${t} au moins est à l’écran`);
      const e2 = Math.min(...l.map((q) => q.ecart));
      if (process.env.ESSAI_MESURES) console.log(nom, t, l.map((q) => q.ecart.toFixed(0)).join(' '));
      // De loin, avant les murs, la ficelle d'une fenêtre ne se lit plus : le créateur l'a choisi ainsi, la menuiserie prend le relais.
      if (t === 'fenetre' && demi === loin && ['trace', 'fondations'].includes(etat)) continue;
      if (e2 < moindre[0]) moindre = [e2, nom];
      verifier(e2 > ECART, `${nom} : ${t === 'porte' ? 'la porte' : 'la fenêtre'} à venir se voit (${e2.toFixed(1)}, il faut plus de ${ECART})`);
    }
  };
  const [pres, loin] = [6, 13];
  for (const etat of ['trace', 'murs_bas', 'murs_finis', 'toit']) for (const ou of ['bois', 'pierre']) await regarder(`${etat}-${ou}-jour`, etat, 13, 20, ou, pres);
  for (const etat of ['trace', 'fondations', 'murs_debut', 'murs_finis', 'charpente']) await regarder(`${etat}-soir-de-loin`, etat, 19.8, 20, 'milieu', loin);
  for (const etat of ['trace', 'murs_finis']) { await regarder(`${etat}-nuit`, etat, 23, 20, 'deux', pres); await regarder(`${etat}-neige`, etat, 13, 46, 'pierre', pres); }
  await regarder('murs_finis-neige-soir', 'murs_finis', 19.8, 46, 'bois', pres);
  await regarder('annexe-soir', 'annexe_murs', 19.8, 20, 'annexe', pres);
  // Changer de modèle en plein chantier : ce qui est à terre suit.
  await montrer('murs_bas', 13, 20, 'bois', pres);
  await pose('avant de changer de modèle');
  const avant = await image();
  await montrer('modeles_changes', 13, 20, 'bois', pres);
  await pose('modèles changés');
  await photo('modeles-changes');
  const change = await comparer(baies.modeles_changes.filter((q) => q.terre && !q.dedans).map((q) => ({ type: q.type, f: q.terre })), avant, await image());
  for (const t of ['porte', 'fenetre']) verifier(Math.max(...change.filter((q) => q.type === t).map((q) => q.ecart)) > 40, `le modèle changé se voit à terre (${JSON.stringify(change)})`);
  // Le temps passe, l'heure tourne : tant que l'ouvrage n'avance pas, le chantier n'est pas repeint.
  await lire(() => {
    window.peints = [];
    const envoyer = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (m, ...reste) { try { const t = JSON.stringify(m, (k, v) => (k === 'carte' ? undefined : v)); if (t?.includes('"genre":"chantier"')) window.peints.push(t.slice(0, 80)); } catch { /* sans intérêt */ } return envoyer.call(this, m, ...reste); };
    window.jeu.session.partie.reglerVitesse(1);
  });
  await o.attendre(4000);
  const repeints = await lire(() => { window.jeu.session.partie.reglerVitesse(0); return window.peints.length; });
  verifier(repeints === 0, `le chantier ne se repeint pas tout seul (${repeints} fois en 4 secondes)`);
  await montrer('murs_finis', 13, 20, 'bois', pres);
  await o.t.net('une étape de plus');
  verifier((await lire(() => window.peints.length)) > 0, 'une étape de plus le repeint');
  // Le petit menu dit ce qu'il reste à poser, sous l'étape ; plus rien une fois tout posé.
  for (const [etat, ou, attendu] of [['murs_finis', 'bois', '1 porte et 3 fenêtres à poser'], ['fenetres', 'bois', '2 fenêtres à poser'], ['sols', 'bois', ''], ['annexe_murs', 'annexe', '1 porte et 1 fenêtre à poser']]) {
    await montrer(etat, 13, 20, ou, pres);
    if ((await lire(() => window.jeu.session.outil)) !== 'agir') await o.t.bouton('Agir', '.outils');
    await o.autour(d[ou], pres);
    await o.t.derouler(await o.m(d[ou].x, d[ou].y));
    const menu = (await o.t.crans()).replace(/\s+/g, ' ');
    verifier(/Étape \d+ sur 10/.test(menu) && (attendu ? menu.includes(attendu) : !/à poser/.test(menu)), `petit menu, ${etat} : « ${attendu} » (${menu})`);
    await photo(`menu-${etat}`);
    await o.t.aCote();
  }
  // Le vrai parcours : la maison se trace dans Construire, et ce n'est qu'un brouillon tant qu'on n'a pas touché « Bâtir ».
  await montrer('trace', 13, 20, 'bois', pres);
  const la = { x: d.pierre.x + 1, y: d.pierre.y + 9.5 };
  const coins = [[-3, -2], [3, -2], [3, 2], [-3, 2], [-3, -2]].map(([x, y]) => ({ x: la.x + x, y: la.y + y }));
  await o.autour(la, pres);
  await o.t.main.section('maison');
  await o.autour(la, pres);
  await o.t.main.matiere('Mur');
  const maisons = async () => (await o.t.etat()).maisons.length;
  const combien = await maisons();
  for (const p of coins) await o.t.toucher(await o.m(p.x, p.y));
  verifier((await maisons()) === combien + 1, 'la maison est tracée');
  await photo('brouillon-porte-proposee');
  await o.t.bouton('Ajouter', '.outils');
  await o.attendre(600);
  verifier(await lire(() => window.jeu.session.partie.enTrace), 'elle attend « Bâtir »');
  await photo('brouillon');
  await o.t.main.finir();
  await o.attendre(900);
  await photo('batir-touche');
  await o.contexte.close();
  console.log(`Du tracé au toit, on voit où seront les portes et les fenêtres (${vue} ; plus petit écart de couleur : ${moindre[0].toFixed(0)}, ${moindre[1]}).`);
}

/** Cultiver : tracer, semer, voir pousser, protéger des oiseaux, moissonner. */
async function champ(vue) {
  const o = await paysNeuf(vue, 'champ');
  const { page, t, m, lire, photo, autour, carte, depart: d } = o;
  await o.garnir();
  await t.toucher({ x: 40, y: 200 });
  await t.main.section('champs');
  await photo('au-jardin');
  await t.main.laCase('champs', 'Champ');
  await photo('que-semer');
  await t.main.clic('.ligne-k', 'Légumes');
  await t.main.clic('.fort-k');
  const [x0, y0] = [d.x + 6, d.y + 20];
  const centre = { x: x0 + 5, y: y0 + 4 };
  await autour(centre, 9);
  for (const y of [1, 4, 7]) await o.bande(x0 + 1, x0 + 9, y0 + y);
  verifier(/environ \d+ paniers? .* · nourrit \d+\sjours?(\set\sdemi)? · \d+ graines?, tu en as/.test(await o.bandeau()), `ce que le champ donnera (${await o.bandeau()})`);
  await photo('trace');
  await t.main.finir();
  verifier((await t.etat()).simulation.parcelles.length === 1, 'le champ est créé');
  // Hors de chez soi : en rouge, avec la raison.
  await t.main.laCase('champs', 'Champ');
  await t.main.clic('.ligne-k', 'Blé');
  await t.main.clic('.fort-k');
  await autour({ x: d.x, y: d.y + 10 }, 9);
  await o.peindre({ x: d.x - 5, y: d.y + 8 }, { x: d.x - 5, y: d.y + 13 });
  verifier(/pas à toi/.test(await o.bandeau()), `pourquoi ce n’est pas possible (${await o.bandeau()})`);
  await photo('trace-refuse');
  await t.main.reculer();
  await t.bouton('Agir', '.outils');
  await autour(centre, 9);
  await t.derouler(await m(centre.x, centre.y));
  verifier(/Champ de légumes.*Bêcher ce champ/.test(await t.crans()), `le champ (${await t.crans()})`);
  await photo('a-becher');
  await t.cran('Bêcher');
  verifier(await o.passer(24 * 12, () => window.jeu.session.partie.etat.simulation.parcelles[0].phase === 'pousse'), 'le champ est bêché et semé');
  await o.attendre(900);
  await t.derouler(await m(centre.x, centre.y));
  verifier(/Mûr dans \d+ jours?/.test(await t.crans()), `quand il sera mûr (${await t.crans()})`);
  await photo('seme');
  await t.aCote();

  // L'épouvantail : le rond qu'il garde se voit à la pose.
  await t.main.section('ateliers');
  await t.main.modele('Épouvantail');
  await o.attendre(300);
  await autour({ x: centre.x, y: centre.y }, 16);
  await t.toucher(await m(centre.x, y0 - 1.2));
  verifier((await t.etat()).exterieurs.some((x) => x.type === 'epouvantail'), 'un épouvantail est posé');
  await photo('epouvantail');
  await t.main.finir();
  await t.bouton('Agir', '.outils');
  await autour(centre, 9);
  verifier(await o.passer(24 * 6, () => window.jeu.session.partie.etat.simulation.parcelles[0].croissance > 0.45), 'il pousse');
  await o.attendre(900);
  await photo('pousse');
  verifier(await o.passer(24 * 20, () => window.jeu.session.partie.etat.simulation.parcelles[0].phase === 'mure'), 'il est mûr');
  await t.derouler(await m(centre.x, centre.y));
  verifier(/Champ de légumes [ |]*Mûr/.test(await t.crans()), `mûr (${await t.crans()})`);
  await photo('mur');
  await t.cran('Moissonner');
  const legumes = async () => (await t.etat()).simulation.stocks.reduce((k, s) => k + (s.contenu.legumes ?? 0), 0);
  const avant = await legumes();
  verifier(await o.passer(24 * 8, () => window.jeu.session.partie.etat.simulation.parcelles[0].phase === 'friche'), 'moissonné');
  verifier((await legumes()) > avant + 5, 'les légumes sont rentrés');
  await o.attendre(900);
  await photo('moissonne');
  // En fin d'été, trop tard pour le blé : la question vient toute seule, sans toucher le champ.
  await lire(() => window.jeu.session.ouvrir(null));
  verifier(await o.passer(24 * 30, () => window.jeu.session.partie.etat.horloge.jour >= 17), 'l’été avance');
  await lire(() => { const { partie } = window.jeu.session; const e = partie.etat; partie.vivre({ ...e, simulation: { ...e.simulation, parcelles: [] } }); window.jeu.session.prendreChamp('ble'); });
  await o.attendre(300);
  await autour(centre, 9);
  for (const y of [1, 4]) await o.bande(x0 + 1, x0 + 9, y0 + y);
  verifier(/Trop tard/.test(await o.bandeau()), `dit dès le tracé (${await o.bandeau()})`);
  await t.main.finir();
  await t.bouton('Regarder', '.outils');
  await page.waitForSelector('.offre-tard:not(.offre-vie):visible');
  await photo('trop-tard-court');
  await ouvrirMessage(o);
  await photo('trop-tard');
  // En Regarder, aucun ordre : seulement le chemin vers Agir.
  verifier(!/Semer quand même/.test(await page.locator('.offre-tard:not(.offre-vie)').innerText()), 'Regarder ne donne pas d’ordre');
  await t.bouton('Passer en Agir', '.offre-tard:not(.offre-vie)');
  await page.waitForSelector('.offre-tard:not(.offre-vie):visible');
  await ouvrirMessage(o);
  await t.bouton('Semer quand même', '.offre-tard:not(.offre-vie)');
  await o.attendre(700);
  verifier(!(await page.locator('.offre-tard:not(.offre-vie)').isVisible()) && (await t.etat()).simulation.personnes[0].ordres.length === 1, 'il va semer quand même');
  await o.contexte.close();
  console.log(`On sème, on garde et on moissonne (${vue}).`);
}

/** Les onze cultures, la cuisine et les réserves par lieu. */
async function cultures(vue) {
  const o = await paysNeuf(vue, 'cultures');
  const { page, t, m, lire, photo, autour, depart: d } = o;
  await o.garnir();
  await t.toucher({ x: 40, y: 200 });
  await t.main.section('champs');
  await photo('au-jardin');
  await t.main.laCase('champs', 'Champ');
  const dit = (await page.locator('.tiroir .ligne-k > b').allInnerTexts()).join(' ');
  verifier(/^Raves.*Pois.*Choux.*Légumes.*Oignons/.test(dit), `les plus faciles d’abord (${dit})`);
  await photo('que-semer');
  await t.main.clic('.ligne-k', 'Lin');
  await photo('que-semer-suite');
  await t.main.clic('.ligne-k', 'Raves');
  await t.main.clic('.fort-k');
  const [x0, y0] = [d.x + 6, d.y + 20];
  const centre = { x: x0 + 5, y: y0 + 4 };
  await autour(centre, 9);
  for (const y of [1, 4, 7]) await o.bande(x0 + 1, x0 + 9, y0 + y);
  await photo('trace');
  await t.main.finir();
  verifier((await t.etat()).simulation.parcelles[0]?.culture === 'raves', 'un champ de raves');
  // Le champ suivant redemande ce qu'on y sème, la dernière culture en valeur.
  await t.main.laCase('champs', 'Champ');
  verifier((await page.locator('.vise-k > .ligne-k > b').innerText()) === 'Raves', 'la dernière choisie est en valeur');
  await t.main.barre();
  await t.bouton('Agir', '.outils');
  await autour(centre, 9);
  await t.derouler(await m(centre.x, centre.y));
  verifier(/Champ de raves.*Changer de culture/.test(await t.crans()), `le champ (${await t.crans()})`);
  await photo('champ');
  await t.entrer('Changer de culture');
  await photo('que-mettre');
  await t.cran('Pois');
  verifier((await t.etat()).simulation.parcelles[0].culture === 'pois', 'rien ne poussait : c’est changé tout de suite');
  verifier(await o.passer(24 * 14, () => window.jeu.session.partie.etat.simulation.parcelles[0].phase === 'pousse'), 'le champ pousse');
  await lire(() => { const { partie } = window.jeu.session; const e = partie.etat; partie.vivre({ ...e, simulation: { ...e.simulation, parcelles: e.simulation.parcelles.map((p) => ({ ...p, croissance: Math.max(p.croissance, 0.6) })) } }); });
  await o.attendre(300);
  await t.derouler(await m(centre.x, centre.y));
  await t.entrer('Changer de culture');
  await t.entrer('Choux');
  const perte = await page.locator('.question-cran').innerText();
  verifier(/perd/i.test(perte) && !(await page.locator('.dialogue').count()), `une question avant, sur place (${perte})`);
  await photo('question');
  await t.entrer('Choux');
  verifier(!(await page.locator('.question-cran').count()), 'toucher encore la ligne retire la question');
  verifier((await t.etat()).simulation.parcelles[0].culture === 'pois', 'garder ne change rien');
  // Un puits tout près, déjà fait : de quoi arroser.
  await lire(() => { const { session: s } = window.jeu; s.changerOutil('jardin'); s.ouvrir(null); s.prendre({ genre: 'exterieur', type: 'puits', modele: 0 }); });
  await autour(centre, 12);
  await t.toucher(await m(centre.x, y0 - 3));
  await t.main.finir();
  await t.bouton('Agir', '.outils');
  await lire(() => { const { partie } = window.jeu.session; const e = partie.etat; const p = e.exterieurs.find((x) => x.type === 'puits'); const s = e.simulation; partie.vivre({ ...e, simulation: { ...s, chantiers: s.chantiers.filter((c) => c.id !== p.id), faits: [...(s.faits ?? []), { id: p.id, genre: 'exterieur', type: 'puits', x: p.x, y: p.y, qualite: 1 }] } }); });
  // Une période sèche : l'annonce, son bouton, et la fiche du champ.
  const sec = await lire(async () => {
    const { session: s } = window.jeu;
    const avant = s.partie.etat;
    for (let jour = 12; jour < 38 + 48; jour++) {
      const e = s.partie.etat;
      const suite = { ...e, horloge: { ...e.horloge, jour, heure: 9 }, simulation: { ...e.simulation, pas: 1440 * jour + 540, parcelles: e.simulation.parcelles.map((p) => ({ ...p, phase: 'pousse', croissance: 0.5, soif: 0.8 })) } };
      s.partie.h = { ...s.partie.h, present: suite };
      s.recolte.attente = 0; s.recolte.tour = false; s.recolte.suivre(0.01);
      if (s.recolte.offre?.cle === 'secheresse') return { jour, texte: s.recolte.offre.texte };
    }
    s.partie.h = { ...s.partie.h, present: avant };
    return null;
  });
  verifier(sec, 'une période sèche se trouve');
  await o.attendre(700);
  await photo('periode-seche');
  await t.derouler(await m(centre.x, centre.y));
  verifier(/Arroser ce champ.*Eau/.test(await t.crans()), `il a soif (${await t.crans()})`);
  await photo('champ-sec');
  await t.cran('Arroser');
  await o.attendre(300);
  await lire(() => window.jeu.session.montrerFile(true));
  await o.attendre(400);
  await t.deplierFile('suite');
  verifier(/Arroser : champ de pois|arrose/i.test(await page.locator('.carte-file').innerText()), `dans ce qu’il fait (${await page.locator('.carte-file').innerText()})`);
  await photo('ce-que-je-fais');
  await lire(() => window.jeu.session.montrerFile(false));
  // Un feu : le menu de la cuisine.
  await lire(() => { const { session: s } = window.jeu; s.changerOutil('meubler'); s.ouvrir(null); s.prendre({ genre: 'meuble', type: 'foyer', modele: 0 }); });
  const feu = { x: centre.x, y: y0 - 6 };
  await autour(feu, 8);
  await t.toucher(await m(feu.x, feu.y));
  await t.main.finir();
  await t.bouton('Agir', '.outils');
  verifier(await o.passer(24 * 6, () => { const { etat: e } = window.jeu.session.partie; const f = e.meubles.at(-1); return !!f && e.simulation.stocks.some((s) => s.objetId === f.id && (s.contenu.bois ?? 0) > 0); }), 'le feu est fait et garni');
  await autour(feu, 8);
  await o.attendre(500);
  const ou = await lire(() => { const { etat: e } = window.jeu.session.partie; const f = e.meubles.at(-1); return { x: f.x, y: f.y }; });
  await lire((id) => { const { session: s } = window.jeu; const f = s.partie.etat.meubles.at(-1); s.recolte.derouler({ meubleId: f.id }, f, s.camera.versEcran({ x: f.x, y: f.y }), true); }, ou);
  await o.attendre(500);
  verifier(/Faire à manger pour tous.*Plat du jour.*Qui cuisine/.test(await t.crans()), `la cuisine (${await t.crans()})`);
  await photo('cuisine');
  await t.entrer('Plat du jour');
  verifier(/^Plat du jour/.test(await t.crans()), `les plats (${await t.crans()})`);
  await photo('plats');
  await t.entrer('Revenir');
  await t.entrer('Qui cuisine');
  await photo('qui-cuisine');
  await t.aCote();
  // La page Réserves, lieu par lieu.
  await lire(() => window.jeu.session.ouvrirRoyaume('Réserves'));
  await o.attendre(700);
  verifier(/Où et combien[\s\S]*Où va quoi/.test(await page.locator('.royaume').innerText()), 'les réserves, où et combien');
  await photo('reserves');
  await toucherCle(o, 'rangee/rangements');
  verifier((await page.locator('.royaume .dedans-std .total-std').count()) > 0, 'un rangement par ligne, avec ce qu’il garde');
  await photo('rangements');
  await toucherCle(o, 'toutes');
  await toucherCle(o, 'reserve/sable');
  verifier(/Sable[\s\S]*D’où cela vient[\s\S]*Rive[\s\S]*Montrer seulement ce que j’ai/.test(await page.locator('.royaume').innerText()), 'tout se montre, avec d’où cela vient');
  await photo('tout-montrer');
  await toucherCle(o, 'toutes');
  verifier(!/Sable/.test(await page.locator('.royaume').innerText()), 'et se replie');
  await o.contexte.close();
  console.log(`On choisit, on arrose, on cuisine et on range (${vue}).`);
}

/** Pêche et collets, vrais outils, leçons, toits qui vieillissent ; et la cuisine à plusieurs, les vivres qui se gâtent. */
async function entretien(vue) {
  const o = await paysNeuf(vue, 'entretien');
  const { page, t, m, lire, photo, autour, depart: d } = o;
  /** Pose l'état voulu, horloge comprise : l'essai regarde l'écran, pas les règles. */
  const poser = (quoi, arg) => lire(([code, a]) => { const { partie } = window.jeu.session; const present = new Function('e', 'a', `return (${code})(e, a);`)(partie.etat, a); partie.h = { ...partie.h, present }; window.jeu.session.version++; }, [quoi.toString(), arg]);
  const menu = (c, p) => lire(([x, q]) => { const { session: s } = window.jeu; s.changerOutil('agir'); s.recolte.derouler(x, q, s.camera.versEcran(q), false); s.roulette.tenue = false; }, [c, p]).then(() => o.attendre(500));
  const pause = (v) => lire((x) => window.jeu.session.partie.reglerVitesse(x), v);
  await o.garnir();
  const chez = await o.monterMaison();
  verifier(await o.passer(24 * 14, () => !window.jeu.session.partie.etat.simulation.chantiers.length), 'la maison est faite');
  await pause(0);

  await poser((e) => ({ ...e, simulation: { ...e.simulation, stocks: e.simulation.stocks.map((s, i) => (i ? s : { ...s, contenu: { ...s.contenu, osier: 20 } })) } }));
  // L'hiver, une maison sans feu : l'alerte porte son bouton, qui met le foyer en main ; et les débuts sont toujours là.
  const present = await lire(() => { const { partie } = window.jeu.session; window.avantHiver = partie.h.present; return partie.etat.horloge.jour; });
  await poser((e) => ({ ...e, horloge: { ...e.horloge, jour: 38, heure: 10 }, simulation: { ...e.simulation, pas: 38 * 1440 + 600 } }));
  await t.bouton('Agir', '.outils');
  await pause(1);
  await page.waitForFunction(() => !!window.jeu.session.recolte.aPoser, null, { timeout: 15000 });
  await pause(0);
  await o.attendre(500);
  verifier(await page.locator('.pastille-debuts').isVisible(), `les débuts restent (jour ${present})`);
  // Une lettre non lue se voit en même temps : l'alerte grave ne la cache pas.
  verifier(await lire(() => !window.jeu.session.recolte.lettre || !!document.querySelector('.annonce-lettre')?.offsetParent), 'la lettre se voit avec l’alerte du feu');
  verifier(/^Pas de feu\s*(Hiver dans \d+ jours?|C’est l’hiver)$/.test(await page.locator('.alerte-grave').innerText()) && (await page.locator('.geste-alerte').innerText()) === 'Poser', `l’alerte du feu, en court (${await page.locator('.boite-alerte').innerText()})`);
  await photo('sans-feu');
  await taper(o, '.geste-alerte');
  verifier((await lire(() => window.jeu.session.main?.type)) === 'foyer', 'le foyer est en main');
  await photo('foyer-en-main');
  await t.toucher(await m(chez.x, chez.y));
  verifier((await t.etat()).meubles.some((x) => x.type === 'foyer'), 'il se pose dans la maison');
  await t.main.finir();
  await lire(() => { const { partie } = window.jeu.session; partie.h = { ...partie.h, present: window.avantHiver }; });
  await t.bouton('Agir', '.outils');
  await o.attendre(400);

  // La berge se touche, sur le sable comme sur l'eau.
  await t.bouton('Agir', '.outils');
  const berges = await lire((q) => {
    const { session: s } = window.jeu;
    s.camera.recadrer({ x0: q.x - 6, y0: q.y - 6, x1: q.x + 6, y1: q.y + 6 }, { marge: 0, anime: false });
    const l = [];
    for (let r = 4; r < 90 && l.length < 12; r += 2) for (let k = 0; k < 40; k++) {
      const p = { x: q.x + 20 + Math.cos((k * Math.PI) / 20) * r, y: q.y + 20 + Math.sin((k * Math.PI) / 20) * r };
      const c = s.recolte.sous(p, 12);
      if (c && 'point' in c && !l.some((x) => Math.hypot(x.x - p.x, x.y - p.y) < 8)) { s.recolte.choisir(c, p); if (s.recolte.lire()?.lignes.some((x) => x.id === 'pecher')) l.push(p); }
    }
    return l;
  }, d);
  verifier(berges.length, 'une berge où pêcher');
  // Un lapin venu boire répond à la place de l'eau, et c'est bien ce que veut le jeu. Il ne se voit qu'une fois la vue sur place : on va de berge en berge jusqu'à une où il n'y a pas de bête à moins de trois mètres.
  let berge = null;
  for (const b of berges) {
    await autour(b, 8);
    await o.attendre(400);
    if (await lire((p) => ![0, 1, 2, 3].some((e) => [0, 1, 2, 3, 4, 5, 6, 7].some((j) => window.jeu.session.gibierSous({ x: p.x + Math.cos((j * Math.PI) / 4) * e, y: p.y + Math.sin((j * Math.PI) / 4) * e }, 0.5) !== null)), b)) { berge = b; break; }
  }
  verifier(berge, `une berge sans bête (${berges.length} vues)`);
  await t.derouler(await m(berge.x, berge.y));
  verifier(/Bord de l’eau.*Pêcher à la ligne/.test(await t.crans()), `la berge (${await t.crans()})`);
  await photo('pecher');
  await t.cran('Pêcher à la ligne');
  await lire(() => window.jeu.session.montrerFile(true));
  await o.attendre(700);
  await t.deplierFile('suite');
  verifier(/Pêcher/.test(await page.locator('.carte-file').innerText()) && (await page.locator('.carte-file').getByText('Outils').isVisible()), `dans ce qu’il fait (${await page.locator('.carte-file').innerText()})`);
  await photo('ce-que-je-fais');

  // Ses outils : la trousse, puis une hache.
  await page.locator('.carte-file').getByText('Outils').click();
  await o.attendre(500);
  verifier(/^Ma trousse.*Hache de bois.*Marteau de bois/.test((await t.crans()).replace(/Marteau de bois.*/, 'Marteau de bois')) || /Ma trousse/.test(await t.crans()), `la trousse (${await t.crans()})`);
  await photo('trousse');
  await t.entrer('Hache');
  verifier(/Hache.*Tailler : hache de bois/i.test(await t.crans()), `une hache (${await t.crans()})`);
  await photo('hache');
  await t.aCote();

  // Un collet et sa prise.
  const ici = { x: chez.x + 6, y: chez.y + 6 };
  await poser((e, p) => ({ ...e, simulation: { ...e.simulation, peche: { ...e.simulation.peche, collets: [{ id: 'collet-1', x: p.x, y: p.y, depuis: 0, usure: 0, prise: { espece: 'lapin', pas: e.simulation.pas } }] } } }), ici);
  await autour(ici, 6);
  await t.derouler(await m(ici.x, ici.y));
  verifier(/^Collet.*Relever le collet/.test(await t.crans()), `le collet (${await t.crans()})`);
  await photo('collet');
  await t.aCote();

  // La hache casse : l'annonce porte le bouton.
  await lire(() => window.jeu.session.ouvrir(null));
  await poser((e) => ({ ...e, simulation: { ...e.simulation, stocks: (() => { let ote = false; return e.simulation.stocks.map((s) => { if (ote || !(s.contenu.outils >= 1)) return s; ote = true; return { ...s, contenu: { ...s.contenu, outils: s.contenu.outils - 1 } }; }); })(), outils: { ...e.simulation.outils, casse: { outil: 'hache', qualite: 'bois', pas: e.simulation.pas }, liste: e.simulation.outils.liste.filter((x) => x.outil !== 'hache') } } }));
  await pause(1);
  await page.waitForFunction(() => window.jeu.session.recolte.offre?.cle === 'outil:hache', null, { timeout: 15000 });
  await pause(0);
  await o.attendre(400);
  // Une lettre passe devant : l'outil est à une touche de là.
  for (let i = 0; i < 4 && !(await page.locator('.offre-vie').isVisible()); i++) await taper(o, '.autres-annonces');
  await photo('outil-casse-court');
  await ouvrirMessage(o);
  verifier(/s’est cassée[\s\S]*Tailler un outil de bois/.test(await page.locator('.offre-vie').innerText()), `l’outil cassé (${await page.locator('.offre-vie').innerText()})`);
  await photo('outil-casse');
  await t.bouton('Tailler un outil de bois', '.offre-vie');
  verifier((await t.etat()).simulation.outils.commandes.length === 1, 'il le taille');

  // Un toit vieilli : la fiche de la maison, la page Logements, l'annonce.
  await poser((e) => ({ ...e, simulation: { ...e.simulation, usure: { ...e.simulation.usure, toits: e.simulation.usure.toits.map((x) => ({ ...x, etat: 0.3, trous: 2 })) } } }));
  await autour(chez, 8);
  await o.attendre(900);
  const maisonId = (await t.etat()).maisons[0].id;
  await menu({ maisonId }, chez);
  verifier(/^Maison.*Réparer le toit/.test(await t.crans()), `le toit (${await t.crans()})`);
  await photo('toit');
  await t.aCote();
  await pause(1);
  await page.waitForFunction(() => window.jeu.session.recolte.offre?.cle.startsWith('reparer:'), null, { timeout: 15000 });
  await pause(0);
  await o.attendre(300);
  await photo('toit-annonce');
  await lire(() => window.jeu.session.ouvrirRoyaume('Logements'));
  await o.attendre(700);
  verifier(/Réparer/.test(await page.locator('.royaume').innerText()), 'réparer depuis les logements');
  await photo('logements');
  await lire(() => document.querySelector('.royaume .retour').click());

  // Un petit feu dans le toit.
  await poser((e, q) => ({ ...e, simulation: { ...e.simulation, usure: { ...e.simulation.usure, feu: { maisonId: e.maisons[0].id, x: q.x, y: q.y, depuis: e.simulation.pas - 5, minutes: 45, prevu: e.horloge.jour } } } }), chez);
  await pause(1);
  await page.waitForFunction(() => window.jeu.session.recolte.grave?.id === 'feu_de_toit', null, { timeout: 15000 }).catch(async () => verifier(false, `l’alerte du feu (${JSON.stringify(await lire(() => window.jeu.session.recolte.grave))})`));
  await pause(0);
  await o.attendre(500);
  await photo('petit-feu');
  await poser((e) => { const { feu, ...usure } = e.simulation.usure; return { ...e, simulation: { ...e.simulation, usure } }; });

  // Des vivres par terre, une rave qui se perd : « Tout ranger », puis la page Réserves.
  await poser((e, q) => ({ ...e, simulation: { ...e.simulation, stocks: [...e.simulation.stocks, { id: 'sol-900', genre: 'sol', x: q.x + 5, y: q.y + 5, contenu: { legumes: 30, poisson: 3 } }], cuisine: { ...e.simulation.cuisine, garde: { ...e.simulation.cuisine.garde, choux: 30 } } } }), chez);
  await pause(1);
  await page.waitForFunction(() => { const { offre } = window.jeu.session.recolte; if (offre && offre.cle !== 'tout_ranger') window.jeu.session.recolte.repondreOffre(false); return offre?.cle === 'tout_ranger'; }, null, { timeout: 25000, polling: 300 });
  await pause(0);
  await o.attendre(400);
  await photo('tout-ranger');
  await lire(() => window.jeu.session.ouvrirRoyaume('Réserves'));
  await o.attendre(800);
  const ecrit = () => page.locator('.royaume').innerText();
  verifier(!/par terre/.test(await ecrit()), '« À faire » est fermée quand on arrive');
  await toucherCle(o, 'rangee/a-faire');
  verifier(/Poisson\s: encore \d+ jours/.test(await ecrit()) && !/Légumes\s: encore/.test(await ecrit()) && /tas par terre/.test(await ecrit()), `ce qui se gâte, et ce qui traîne (${await ecrit()})`);
  await photo('se-gate');
  // Les outils et la pêche ont leur écran, dans la même rubrique « Domaine ».
  for (const [ecran, nom, titre] of [['Équipement', 'les-outils', 'Équipement'], ['Équipement', 'la-peche', 'Pêche']]) {
    await versPage(o, 'Domaine', ecran);
    await o.attendre(400);
    verifier((await ecrit()).includes(titre), `${titre} (${ecran})`);
    await lire((x) => [...document.querySelectorAll('.royaume :is(h2, .nom-page-r)')].filter((h) => h.textContent === x).at(-1).scrollIntoView({ block: 'start' }), titre);
    await photo(nom);
  }
  verifier(/En bon état|Tous en bon état/.test(await ecrit()) && /Ligne à pêche/.test(await ecrit()) && !/Collets/.test(await ecrit()), `la page Équipement (${await ecrit()})`);
  await versPage(o, 'Domaine', 'Réserves');
  await o.attendre(400);
  await toucherCle(o, 'rangee/a-faire');
  await toucherCle(o, 'tout-ranger');
  await o.attendre(300);
  verifier((await t.etat()).simulation.personnes[0].ordres.some((x) => x.cle === 'g:*'), 'il va tout ranger');
  await lire(() => document.querySelector('.royaume .retour').click());

  // Quelqu'un à sa solde, forgeron et cuisinière ; un foyer et un fumoir.
  const feu = { x: chez.x + (chez.x > d.x + 20 ? -10 : 6), y: chez.y };
  await lire(([a, b]) => {
    const { session: s } = window.jeu;
    s.changerOutil('meubler'); s.ouvrir(null); s.prendre({ genre: 'meuble', type: 'foyer', modele: 0 });
    s.camera.recadrer({ x0: a.x - 6, y0: a.y - 6, x1: a.x + 6, y1: a.y + 6 }, { marge: 0, anime: false });
    s.toucher(s.camera.versEcran(a), { double: false });
    s.prendre({ genre: 'exterieur', type: 'fumoir', modele: 0 });
    s.toucher(s.camera.versEcran(b), { double: false });
    s.prendre(null); s.changerOutil('agir');
  }, [feu, { x: feu.x + 4, y: feu.y }]);
  const la = await lire(() => { const { etat: e } = window.jeu.session.partie; return { foyer: e.meubles.find((x) => x.type === 'foyer')?.id, fumoir: [...e.exterieurs, ...e.meubles].find((x) => x.type === 'fumoir')?.id }; });
  verifier(la.foyer && la.fumoir, `un foyer et un fumoir (${JSON.stringify(la)})`);
  await poser((e, a) => {
    const s = e.simulation;
    const [f, g] = [e.meubles.find((x) => x.id === a.foyer), [...e.exterieurs, ...e.meubles].find((x) => x.id === a.fumoir)];
    const fait = (x, genre) => ({ id: x.id, genre, type: x.type, x: x.x, y: x.y, qualite: 1 });
    const moi = s.personnes[0];
    const margot = { ...moi, id: 'journalier-900', nom: 'Margot', statut: 'solde', vocation: 'forgeron', metiers: { forgeron: 1.1, paysan: 1 }, x: f.x + 1.5, y: f.y + 1.5, ordres: [], activite: { genre: 'attendre', etape: 'faire', fait: 0 }, chemin: [], contrat: { salaire: 0, depuis: s.pas, paye: 0 } };
    return { ...e, horloge: { ...e.horloge, heure: 10 }, simulation: { ...s, personnes: [{ ...moi, x: f.x - 1.5, y: f.y + 1.5, ordres: [], chemin: [], activite: { genre: 'attendre', etape: 'faire', fait: 0 } }, margot], chantiers: [], faits: [...(s.faits ?? []), fait(f, 'meuble'), fait(g, e.meubles.includes(g) ? 'meuble' : 'exterieur')],
      stocks: [...s.stocks.filter((x) => x.objetId !== f.id && x.objetId !== g.id), { id: `k:${f.id}`, genre: 'foyer', objetId: f.id, x: f.x, y: f.y, contenu: { bois: 8 } }, { id: `k:${g.id}`, genre: 'reserve', objetId: g.id, x: g.x, y: g.y, contenu: {} }] } };
  }, la);
  await pause(1);
  await o.attendre(1200);
  await pause(0);
  await autour(feu, 7);
  await menu({ cuisine: 'qui' }, feu);
  verifier(/Margot/.test(await t.crans()), `qui cuisine (${await t.crans()})`);
  await t.cran('Margot');
  await menu({ cuisine: 'qui' }, feu);
  await photo('cuisinier-nomme');
  await t.aCote();
  await menu({ cuisine: 'plat' }, feu);
  verifier(/Au choix de Margot/.test(await t.crans()), `les plats (${await t.crans()})`);
  await t.cran('Potée');
  await menu({ cuisine: 'plat' }, feu);
  await photo('plat-impose');
  await t.aCote();
  await menu({ meubleId: la.foyer }, feu);
  await photo('cuisine-a-deux');
  await t.aCote();
  // Le fumoir : la même fenêtre que les ateliers, au toucher comme au doigt tenu.
  await ouvrirAtelier(o, { x: feu.x + 4, y: feu.y, id: la.fumoir });
  verifier(/Fumoir.*À fumer.*Poisson fumé.*Viande fumée.*Commander/.test(await o.carte()), `le fumoir (${await o.carte()})`);
  await photo('fumoir');
  await lire(() => window.jeu.session.ouvrir(null));
  await menu({ personneId: 'journalier-900' }, feu);
  verifier(/Son métier/.test(await t.crans()) && /Sa trousse/.test(await t.crans()), `son métier et sa trousse (${await t.crans()})`);
  await t.entrer('Son métier');
  verifier(/Leçon de forgeron/i.test(await t.crans()), `une leçon (${await t.crans()})`);
  await photo('lecon');
  await t.aCote();
  await o.contexte.close();
  console.log(`On pêche, on entretient et l’on s’outille (${vue}).`);
}

/** La loupe des tiroirs de Construire : elle cherche dans tout le mode, au-dessus du clavier du téléphone. */
async function chercher(vue) {
  const o = await paysNeuf(vue, 'chercher');
  const { page, t, lire, photo } = o;
  const k = t.main;
  // Au sommet des trente niveaux : la loupe a tout à trouver.
  await auNiveau(o.lire, 30);
  const loupe = async () => { await k.ouvrir(); await k.clic('.loupe-k'); verifier(await page.locator('.champ-k').evaluate((x) => x === document.activeElement), 'le champ a la main : le clavier s’ouvre'); };
  const cases = () => lire(() => [...document.querySelectorAll('.place-k .case-k b')].filter((b) => b.offsetParent).map((b) => b.textContent.replace(/\u00a0/g, ' ')));
  const ecrire = async (mot) => { await page.locator('.champ-k').fill(mot); await o.attendre(400); };
  /** Un clavier de téléphone : la page garde sa taille, la partie visible rétrécit. */
  const clavier = (px) => lire((h) => {
    document.querySelector('.faux-clavier')?.remove();
    const v = window.vraiViewport ??= window.visualViewport;
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: h ? Object.assign(new EventTarget(), { height: innerHeight - h, width: innerWidth, offsetTop: 0, offsetLeft: 0, scale: 1 }) : v });
    if (h) { const k = document.createElement('div'); k.className = 'faux-clavier'; k.textContent = 'clavier du téléphone'; k.style.cssText = `position:fixed;left:0;right:0;bottom:0;height:${h}px;background:#c9cdd4;color:#445;display:grid;place-items:center;z-index:99;opacity:.98;font:16px sans-serif`; document.body.append(k); }
    window.jeu.session.version++;
  }, px);
  await k.section('ateliers');
  const haut = await lire(() => ['.presse-k', '.loupe-k'].map((x) => { const b = document.querySelector(x).getBoundingClientRect(); return { x: b.x, l: b.width, h: b.height }; }));
  verifier(haut[1].l >= 44 && haut[1].h >= 44 && (!haut[0].l || haut[1].x >= haut[0].x + haut[0].l - 1), `la loupe est à droite de « À faire » (${JSON.stringify(haut)})`);
  await photo('loupe');
  await loupe();
  if (!o.ordi) await clavier(vue === 'portrait' ? 300 : 190);
  await o.attendre(300);
  verifier((await cases()).length === 0 && /Écris un mot/.test(await o.carte()), 'rien tant que rien n’est écrit');
  await ecrire('epou');
  verifier((await cases())[0] === 'Épouvantail', `sans accents (${await cases()})`);
  if (!o.ordi) {
    const b = await lire(() => { const [c, f, i] = ['.place-k .case-k b', '.faux-clavier', '.champ-k'].map((x) => document.querySelector(x).getBoundingClientRect()); return { carte: c.top, clavier: f.top, champ: i.top, zoom: Number.parseFloat(getComputedStyle(document.querySelector('.champ-k')).fontSize) }; });
    verifier(b.carte + 14 <= b.clavier && b.champ >= 0 && b.zoom >= 16, `la case et le champ au-dessus du clavier (${JSON.stringify(b)})`);
  }
  await photo('epouvantail');
  await ecrire('a');
  verifier((await cases()).length > 5, 'dès la première lettre');
  await photo('une-lettre');
  await ecrire('zzz');
  verifier((await page.locator('.rien-k').innerText()).trim() === 'Rien de ce nom', 'rien trouvé');
  await photo('rien');
  await ecrire('arroser');
  verifier((await cases()).includes('Puits'), `par l’utilité (${await cases()})`);
  await photo('utilite');
  await clavier(0);
  await o.attendre(300);
  await k.clic('.loupe-k');
  verifier(await page.locator('.sections-k').isVisible() && (await k.ou()).section === 'ateliers' && !(await page.locator('.champ-k').isVisible()), 'la croix rend la section d’avant');
  // Ce que l'on a trouvé ouvre la liste de sa case, sur sa ligne ; puis se place.
  await loupe();
  await ecrire('epouvantail');
  await k.clic('.place-k .case-k', 'Épouvantail');
  verifier((await k.ou()).liste === 'case' && (await page.locator('.vise-k > .ligne-k > b').innerText()) === 'Épouvantail', 'sa liste s’ouvre, sur lui');
  await k.clic('.fort-k');
  verifier((await lire(() => window.jeu.session.main?.type)) === 'epouvantail' && !(await page.locator('.tiroir').isVisible()), 'il est en main, le tiroir refermé');
  await k.renoncer();
  for (const id of ['maison', 'ranger', 'etablis', 'ateliers', 'champs', 'betes', 'arbres', 'vegetation', 'clotures', 'village', 'terrain', 'zones']) { await k.section(id); await photo(`section-${id}`); }
  await k.laCase('clotures', 'd-cloture');
  verifier(/Clôture de piquets[\s\S]*Grille en fer/.test(await o.carte()), 'les clôtures, de la plus simple à la plus riche');
  await photo('versions-cloture');
  // Poser, tourner, déplacer, lire à quoi il sert, enlever.
  const { x: dx, y: dy } = o.depart;
  const la = { x: dx + 8, y: dy + 30 };
  await k.modele('Puits');
  await o.autour(la, 7);
  await t.toucher(await o.m(la.x, la.y));
  const puits = async () => (await t.etat()).exterieurs.find((x) => x.type === 'puits');
  verifier(await puits(), 'le puits est posé');
  await k.finir();
  const { id } = await puits();
  const choisir = async () => { await lire((x) => { const { session: s } = window.jeu; s.ouvrir(null); s.selection.choisir({ genre: 'exterieur', exterieurId: x }); s.version++; }, id); await o.attendre(300); };
  await choisir();
  const { angle } = await puits();
  await k.agir('Déplacer');
  await k.clic('.outils button', 'Tourner');
  await k.clic('.outils .terminer');
  verifier((await puits()).angle !== angle, 'il tourne');
  await choisir();
  await o.peindre(la, { x: la.x + 2, y: la.y + 1 });
  verifier(Math.abs((await puits()).x - la.x - 2) < 0.8, `il se déplace (${JSON.stringify(await puits())})`);
  await choisir();
  await k.clic('.modif-k .info-k');
  await o.attendre(300);
  verifier(/À quoi il sert[\s\S]*eau/.test(await page.locator('.tiroir').innerText()), 'à quoi il sert');
  await photo('details-puits');
  await choisir();
  await k.agir('Enlever');
  verifier(!(await puits()), 'il s’enlève');
  // Le classement : l'utilité avant le milieu d'un mot, chaque case une fois, et rien ne déborde, à 390 puis à 360 px.
  const taille = page.viewportSize();
  for (const [mot, premier, ensuite] of [['eau', /^Moulin à eau/, ['Puits', 'Abreuvoir', 'Fontaine']], ['dormir', /^Lit/], ['chaise', /^Chaise/], ['champ', /^Champ/], ['pave', /Pavés/], ['fosse', /^Creuser/]]) {
    await loupe();
    await ecrire(mot);
    const l = await cases();
    verifier(premier.test(l[0]) && new Set(l).size === l.length, `« ${mot} » (${l})`);
    // Le mot dans le nom d'abord, puis tout ce qui sert à cela, avant Roseaux et Panneau.
    if (ensuite) verifier(ensuite.every((x) => l.slice(1, l.indexOf('Roseaux')).some((y) => y.startsWith(x))), `« ${mot} » : ce qui donne de l’eau vient ensuite (${l})`);
    for (const large of vue === 'portrait' ? [390, 360] : [taille.width]) {
      await page.setViewportSize({ width: large, height: taille.height });
      await o.attendre(250);
      const deborde = await lire(() => [...document.querySelectorAll('.place-k .case-k b')].filter((x) => { const [a, c] = [x.getBoundingClientRect(), x.parentElement.getBoundingClientRect()]; return a.left < c.left - 0.5 || a.right > c.right + 0.5 || x.scrollWidth > x.clientWidth + 1; }).map((x) => x.textContent));
      verifier(!deborde.length, `rien ne déborde à ${large} px (${deborde})`);
      await photo(`classement-${mot}-${large}`);
    }
    await page.setViewportSize(taille);
    await o.attendre(200);
    await k.clic('.loupe-k');
  }
  await loupe();
  await ecrire('fosse');
  await k.clic('.place-k .case-k', 'Creuser');
  await k.clic('.fort-k');
  verifier((await lire(() => window.jeu.session.pinceau.travail)) === 'creuser', 'on creuse');
  await o.contexte.close();
  console.log(`On cherche dans tout Construire (${vue}).`);
}

/** Bâtir rangé comme les meubles : une carte par sorte, son petit menu, « Détails », la loupe ; puis les trois niveaux d'avance partout. */
async function batir(vue) {
  let o = await paysNeuf(vue, 'batir');
  let { page, t, lire, photo } = o;
  let k = t.main;
  const visibles = (sel) => lire((x) => [...document.querySelectorAll(x)].filter((b) => b.offsetParent).map((b) => b.textContent.replace(/\u00a0/g, ' ')), sel);
  const cases = () => visibles('.place-k .case-k > b');
  const lignes = () => visibles('.ligne-k > b');
  await o.garnir();
  // Au sommet, toutes les matières s'offrent ; les trois niveaux d'avance se regardent plus bas.
  await auNiveau(lire, 30);
  await lire(() => { window.jeu.session.camera.recadrerTerrain(false); });
  const { x: dx, y: dy } = o.depart;
  const la = { x: dx + 8, y: dy + 30 };
  await o.autour(la, 7);
  await k.section('maison');
  verifier((await cases()).join() === 'Maison,Hutte,Mur,Sol,Toit,Porte,Fenêtre,Portillon', `la maison, une case par sorte (${await cases()})`);
  await photo('maison');
  await k.laCase('maison', 'Mur');
  const murs = await lignes();
  verifier(murs[0] === 'Torchis' && murs.includes('Colombages et torchis') && murs.at(-1) === 'Murs de marbre', `tous les murs dans une liste (${murs})`);
  await photo('murs');
  await k.clic('.info-k');
  verifier(/À quoi cela sert[\s\S]*tracer/.test(await page.locator('.tiroir').innerText()), 'le « i » dit à quoi cela sert');
  await photo('details-mur');
  await k.reculer();
  verifier((await lignes()).length === murs.length, 'un cran en arrière : la liste');
  await k.modele('Murs de bois');
  verifier((await lire(() => window.jeu.session.materiaux.mur)) === 'bois', 'le mur de bois est choisi');
  await o.autour(la, 7);
  for (const [x, y] of [[-3, -3], [3, -3], [3, 3], [-3, 3], [-3, -3]]) await t.toucher(await o.m(la.x + x, la.y + y));
  verifier((await t.etat()).maisons.length === 1, 'une maison se trace');
  if (await page.locator('.outils button', { hasText: 'Plus tard' }).count()) await t.bouton('Plus tard', '.outils');
  await k.finir();
  const maison = async () => (await t.etat()).maisons[0];
  // La pièce touchée : son petit menu, puis la même liste, réglée sur ce qu'elle a.
  const choisirPiece = async () => { await k.barre(); await lire(() => { const { session: s } = window.jeu; s.changerOutil('batir'); s.ouvrir(null); const [q] = s.partie.etat.maisons; s.selection.choisir({ genre: 'piece', maisonId: q.id, pieceId: q.pieces[0].id }); s.version++; }); await o.attendre(300); };
  for (const [nom, modele, cle, voulu] of [['Sol', 'Gravier', 'sol', 'gravier'], ['Murs', 'Torchis', 'mur', 'torchis'], ['Toit', 'Lauzes', 'toit', 'lauzes']]) {
    await choisirPiece();
    if (nom === 'Sol') await photo('petit-menu-piece');
    await k.agir(nom);
    verifier((await k.ou()).liste === 'change' && await page.locator('.fort-k').isDisabled(), `${nom} : la liste s’ouvre sur la matière du moment`);
    await photo(`changer-${cle}`);
    await k.clic('.ligne-k', modele);
    await k.clic('.fort-k');
    const m = await maison();
    verifier((cle === 'toit' ? m.toit : m.pieces[0][cle]) === voulu, `${nom} : ${modele} (${JSON.stringify([m.toit, m.pieces[0].sol, m.pieces[0].mur])})`);
  }
  // Une porte, une fenêtre, et leur modèle.
  for (const [type, nom, x, y, modele, style] of [['porte', 'Porte', 0, 3, 'Porte de chêne', 'porte_chene'], ['fenetre', 'Fenêtre', 0, -3, 'Fenêtre à croisillons', 'fenetre_croisillons']]) {
    await k.barre();
    await k.laCase('maison', nom);
    verifier(!(await lignes()).some((q) => /Portillon/.test(q)), `pas de portillon dans un mur plein (${await lignes()})`);
    await k.clic('.fort-k');
    await o.autour(la, 7);
    await t.toucher(await o.m(la.x + x, la.y + y));
    verifier((await maison()).ouvertures.some((q) => q.type === type), `${nom} posée`);
    await k.finir();
    await lire((q) => { const { session: s } = window.jeu; const [m] = s.partie.etat.maisons; s.ouvrir(null); s.selection.choisir({ genre: 'ouverture', maisonId: m.id, ouvertureId: m.ouvertures.find((z) => z.type === q).id }); s.version++; }, type);
    await o.attendre(300);
    await k.agir('Modèle');
    await photo(`modeles-${type}`);
    await k.clic('.ligne-k', modele);
    await k.clic('.fort-k');
    verifier((await maison()).ouvertures.find((q) => q.type === type).style === style, modele);
  }
  await k.barre();
  await k.laCase('maison', 'Sol');
  // Avec les niveaux, du moins cher au plus cher.
  verifier((await lignes())[0] === 'Terre battue', `la terre battue en tête (${await lignes()})`);
  await photo('sol-a-peindre');
  // La loupe : un mur et un sol, par leur matière.
  await k.ouvrir();
  await k.clic('.loupe-k');
  await page.locator('.champ-k').fill('pierre');
  await o.attendre(500);
  const trouves = await cases();
  verifier(trouves.includes('Dalles de pierre') && trouves.includes('Pierre de taille'), `un mur et un sol (${trouves})`);
  await photo('loupe');
  await k.clic('.place-k .case-k', 'Pierre de taille');
  verifier((await page.locator('.vise-k > .ligne-k > b').innerText()) === 'Pierre de taille', 'la liste des murs, sur lui');
  await photo('loupe-versions');
  await k.clic('.fort-k');
  verifier(await lire(() => window.jeu.session.main?.genre === 'mur' && window.jeu.session.materiaux.mur === 'pierre_taille' && !window.jeu.session.tiroir), 'le mur de pierre est en main');
  // Récents : ce qui vient d'être bâti, la dernière chose d'abord.
  await k.finir();
  await k.section('recents');
  verifier((await cases()).slice(0, 2).join() === 'Fenêtre,Porte', `Récents (${await cases()})`);
  await photo('recents');
  await o.contexte.close();

  // ── Trois niveaux d'avance.
  o = await paysNeuf(vue, 'batir-niveaux');
  ({ page, t, lire, photo } = o);
  k = t.main;
  const niveau = async (n) => { await lire((x) => { const { session: s } = window.jeu; const e = s.partie.etat; s.partie.vivre({ ...e, simulation: { ...e.simulation, richesse: { ...e.simulation.richesse, niveau: x, rang: Math.ceil(x / 5) } } }); }, n); await o.attendre(200); };
  verifier(await lire(() => !!window.jeu.session.partie.etat.simulation.richesse), 'les niveaux comptent');
  await o.garnir();
  // Au bout de chaque ligne : son niveau, et un point. De jour, de nuit, avec peu, puis sans rien.
  const stock = (contenu) => lire((c) => { const { partie } = window.jeu.session; const e = partie.etat; partie.vivre({ ...e, simulation: { ...e.simulation, stocks: e.simulation.stocks.map((x, i) => ({ ...x, contenu: i ? {} : c })) } }); }, contenu);
  const signes = () => lire(() => [...document.querySelectorAll('.rang-k')].map((r) => {
    const [nom, etat, point, i] = ['.ligne-k > b', '.etat-k', '.point-k', '.info-k'].map((x) => r.querySelector(x));
    const [n, e, p, q] = [nom, etat, point, i].map((x) => x?.getBoundingClientRect());
    return { nom: nom.textContent, mot: etat.textContent, point: point?.className.replace('point-k p-', ''), dit: r.querySelector('.ligne-k').getAttribute('aria-label'), bien: !!p && n.right <= e.left && e.right <= p.left && p.right <= q.left && e.height < 20 };
  }));
  await niveau(8);
  for (const [nom, contenu, voulus] of [['peu', { osier: 1, planches: 40, bois: 40 }, 'partie,tout,rien,rien'], ['rien', {}, 'rien,rien,rien,rien']]) {
    await stock(contenu);
    for (const teinte of ['Clair', 'Sombre']) {
      await t.bouton('Menu', '.outils');
      await t.bouton(teinte, '.tiroir');
      await lire(() => window.jeu.session.ouvrir(null));
      await k.laCase('ranger', 'coffre');
      await k.clic('.ligne-k', 'Panier');
      await o.attendre(700);
      const l = await signes();
      verifier(l.map((x) => x.nom).join() === 'Panier,Caisse de bois,Tonneau,Coffre' && l.every((x) => x.bien && /^Niv\.\u00a0\d+$/.test(x.mot)), `le niveau et le point, chacun à sa place (${JSON.stringify(l)})`);
      verifier(await page.locator('.look-k').first().getAttribute('aria-pressed') === 'true' && await page.locator('.look-k').first().getAttribute('data-cle') === 'look/0', 'la vignette de gauche, le dessin de base, est la choisie');
      verifier(l.map((x) => x.point).join() === voulus, `${nom} : les points (${JSON.stringify(l)})`);
      verifier(/Osier/.test(await page.locator('.prix-k > .manque-std').innerText()), 'ce qui manque a son nom, en bas');
      await photo(`signes-${nom}-${teinte.toLowerCase()}`);
      if (nom === 'rien') {
        await k.clic('.ligne-k', 'Coffre');
        verifier(await lire(() => [...document.querySelectorAll('.prix-k > .case-std')].every((e) => e.scrollWidth <= e.clientWidth && e.scrollHeight <= e.clientHeight)), 'les noms tiennent dans leurs cases');
        await photo(`signes-coffre-${teinte.toLowerCase()}`);
      }
    }
  }
  // La liste ouverte suit les réserves toute seule, sans que l'on touche à rien ; et rien ne se relit à chaque image.
  await k.laCase('ranger', 'coffre');
  await stock({ osier: 40 });
  await o.attendre(2200);
  verifier((await signes())[0].point === 'tout', `le point suit les réserves (${JSON.stringify((await signes())[0])})`);
  await k.section('ranger');
  const relues = await lire(async () => {
    const c = window.jeu.session.construire;
    let n = 0;
    c.sections = function () { n++; return Object.getPrototypeOf(this).sections.call(this); };
    for (let i = 0; i < 60; i++) await new Promise((x) => requestAnimationFrame(x));
    delete c.sections;
    return n;
  });
  verifier(relues < 30, `les cases ne se relisent pas à chaque image (${relues} fois en 60 images)`);
  await stock({});
  // Toutes les listes de toutes les sections : les niveaux, les points et les « i » en colonnes ; la vignette la plus à gauche est la choisie.
  await niveau(30);
  await k.ouvrir();
  // Sur les plus petits téléphones aussi, debout et couchés.
  for (const taille of o.ordi ? [null] : [null, vue === 'paysage' ? [568, 320] : [320, 568]]) {
    if (taille) { await page.setViewportSize({ width: taille[0], height: taille[1] }); await o.attendre(600); }
    const [listes, fautes] = await lire(async () => {
      const { construire: k } = window.jeu.session;
      const image = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const [mal, vus] = [[], new Set()];
      for (const c of k.sections().filter((x) => x.id !== 'recents').flatMap((x) => x.cases)) {
        k.ouvrirCase(c);
        await image();
        const gauche = (sel, bord) => new Set([...document.querySelectorAll(`.liste-k ${sel}`)].map((e) => Math.round(e.getBoundingClientRect()[bord])));
        if ([gauche('.niv-k', 'left'), gauche('.niv-k', 'right'), gauche('.point-k', 'left'), gauche('.info-k', 'left')].some((x) => x.size > 1)) mal.push(`${c.nom} : colonnes`);
        if ([...document.querySelectorAll('.liste-k .niv-k')].some((e) => e.scrollWidth > e.clientWidth || e.getBoundingClientRect().height > 20)) mal.push(`${c.nom} : niveau coupé`);
        const l = [...document.querySelectorAll('.look-k')];
        for (const e of document.querySelectorAll('.ligne-k > b')) if (e.scrollWidth > e.clientWidth) mal.push(`« ${e.textContent} » : coupé`);
        if (l.length && l.findIndex((e) => e.getAttribute('aria-pressed') === 'true') !== 0) mal.push(`${c.nom} : vignette`);
        vus.add(c.id);
      }
      k.fermerListe();
      return [vus.size, mal];
    });
    verifier(listes > 60 && !fautes.length, `${listes} listes alignées, ${taille ? taille.join('x') : vue} (${fautes})`);
  }
  if (!o.ordi) { await page.setViewportSize(VUES[vue]); await o.attendre(600); }
  await k.section('betes');
  await photo('animaux');
  const betes = await cases();
  verifier(betes.length === 5 && ['Basse-cour', 'Abreuvoir', 'Ruche', 'Râtelier à foin', 'Familiers'].every((x) => betes.includes(x)), `tout ce qui sert aux bêtes (${betes})`);
  await k.laCase('betes', 'Basse-cour');
  await photo('animaux-basse-cour');
  await k.laCase('betes', 'Familiers');
  await photo('animaux-familiers');
  await t.bouton('Menu', '.outils');
  await t.bouton('Clair', '.tiroir');
  await lire(() => window.jeu.session.ouvrir(null));
  await o.garnir();
  for (const n of [1, 8]) {
    await niveau(n);
    await k.section('dormir');
    await o.attendre(1200);
    await photo(`n${n}-dormir`);
    await k.laCase('dormir', 'lit');
    const dernier = n === 1 ? 'Lit de planches' : 'Lit en bois';
    verifier((await lignes()).at(-1) === dernier, `rien au-delà : ${dernier} (${await lignes()})`);
    await photo(`n${n}-lits`);
    await k.section('ranger');
    await photo(`n${n}-ranger`);
    verifier(!/Niveau|ton niveau/.test(await page.locator('.tiroir').innerText()), 'le niveau ne se lit pas ici');
    await k.section('village');
    verifier(!(await cases()).some((x) => ['Fontaine', 'Statue', 'Kiosque', 'Horloge'].includes(x)), `au village (${await cases()})`);
    await photo(`n${n}-village`);
    await k.laCase('maison', 'Mur');
    const l = await lignes();
    verifier(l.includes('Murs de bois') && !l.includes('Murs de marbre') && l.includes('Murs de pierre') === (n === 8), `les murs (${l})`);
    await photo(`n${n}-murs`);
    await k.ouvrir();
    await k.clic('.loupe-k');
    await page.locator('.champ-k').fill('marbre');
    await o.attendre(500);
    verifier(!(await cases()).some((x) => /marbre/i.test(x)), `la loupe n’en dit rien (${await cases()})`);
    await photo(`n${n}-loupe`);
    await k.clic('.loupe-k');
    await k.barre();
  }
  // Un baldaquin déjà posé, bien au-dessus de son niveau : il se touche, se tourne, se déplace, s'enlève.
  await niveau(1);
  const ici = { x: o.depart.x + 8, y: o.depart.y + 30 };
  await k.section('dormir');
  await lire((p) => { const { session: s } = window.jeu; s.ouvrir(null); s.prendre({ genre: 'meuble', type: 'baldaquin', modele: 0, fixe: true }); s.camera.recadrer({ x0: p.x - 7, y0: p.y - 7, x1: p.x + 7, y1: p.y + 7 }, { marge: 0, anime: false }); s.toucher(s.camera.versEcran(p), { double: false }); s.prendre(null); s.construire.terminer(); s.changerOutil('meubler'); s.ouvrir(null); s.selection.choisir(null); s.version++; }, ici);
  await o.attendre(500);
  const lit = async () => (await t.etat()).meubles.find((x) => x.type === 'baldaquin');
  verifier(await lit(), 'un baldaquin posé');
  await o.autour(ici, 6);
  const toucherLit = async (p) => { await lire((x) => { const { session: s } = window.jeu; s.changerOutil('meubler'); s.ouvrir(null); s.selection.choisir({ genre: 'meuble', meubleId: x }); s.version++; }, (await lit()).id); await o.attendre(300); return p; };
  await toucherLit();
  const actions = await visibles('.case-m');
  verifier(['Déplacer', 'Enlever'].every((x) => actions.includes(x)) && !actions.includes('Améliorer'), `son menu (${actions})`);
  await photo('baldaquin');
  const { angle } = await lit();
  await k.agir('Déplacer');
  await k.clic('.outils button', 'Tourner');
  await k.clic('.outils .terminer');
  verifier((await lit()).angle !== angle, 'il tourne');
  await toucherLit();
  await o.peindre(ici, { x: ici.x + 2, y: ici.y });
  verifier(Math.abs((await lit()).x - ici.x - 2) < 0.8, `il se déplace (${JSON.stringify(await lit())})`);
  await k.laCase('dormir', 'lit');
  verifier(/Baldaquin[\s\S]*Déjà à toi/.test(await page.locator('.tiroir').innerText()), `il reste dans la liste (${await lignes()})`);
  await k.clic('.ligne-k', 'Baldaquin');
  verifier(await page.locator('.fort-k').isDisabled(), 'mais ne se replace pas');
  await photo('deja-a-toi');
  await k.barre();
  if (vue === 'portrait') {
    // Le marchand : ni cuivre ni étain, et des meubles à sa portée.
    await lire(() => window.jeu.session.ouvrir(null));
    await t.bouton('Agir', '.outils');
    verifier(await o.passer(24 * 6, () => window.jeu.session.partie.etat.simulation.personnes.some((p) => p.etal?.etape === 'tenir')), 'le marchand s’installe');
    const etal = await lire(() => { const { etal: x } = window.jeu.session.partie.etat.simulation.personnes.find((p) => p.etal); return { coffre: Object.keys(x.coffre), meubles: (x.meubles ?? []).map((m) => m.type) }; });
    verifier(etal.coffre.includes('fer') && !etal.coffre.includes('cuivre') && !etal.coffre.includes('etain'), `ce qu’il apporte (${JSON.stringify(etal)})`);
    await t.bouton('Royaume', '.outils');
    await versPage(o, 'Argent', 'Commerce');
    await o.attendre(500);
    await page.locator('[data-cle="sens/acheter"]').click();
    await o.attendre(300);
    await photo('marchand');
  }
  // Trois touchers pressés sur « Bâtir » : un seul arbre, encore en main ; ni « Terminer », ni ce qui est dessous.
  if (await page.locator('.royaume').isVisible()) { await taper(o, '.royaume .retour'); await o.attendre(500); }
  await k.modele('Pommier');
  await o.attendre(500);
  const arbres = async () => (await t.etat()).exterieurs.filter((x) => x.type === 'pommier').length;
  const avantArbres = await arbres();
  const bati = await page.locator('.outils .terminer').boundingBox();
  const surBatir = [bati.x + bati.width * 0.7, bati.y + bati.height / 2];
  for (let i = 0; i < 3; i++) { await (o.ordi ? page.mouse.click(...surBatir) : page.touchscreen.tap(...surBatir)); await page.waitForTimeout(90); }
  await o.attendre(500);
  verifier((await arbres()) === avantArbres + 1 && (await lire(() => window.jeu.session.main?.type)) === 'pommier' && !(await page.locator('.royaume').isVisible()), `trois touchers pressés : un arbre, toujours en main (${await arbres() - avantArbres})`);
  await k.finir();
  await k.barre();
  // Un terrain à cent pièces ou plus : la question d'abord, au-dessus des boutons ; ailleurs l'efface, la zone peinte reste.
  if (await page.locator('.royaume').isVisible()) { await taper(o, '.royaume .retour'); await o.attendre(500); }
  await lire(() => { const { partie } = window.jeu.session; const e = partie.etat; partie.vivre({ ...e, simulation: { ...e.simulation, pieces: 5000, terrainOffert: 0 } }); });
  await k.laCase('zones', 'Mon terrain');
  await photo('mon-terrain');
  await k.clic('.ligne-k', 'Agrandir');
  await k.clic('.fort-k');
  const terrain = await lire(() => {
    const { session: s } = window.jeu; const { partie } = s;
    s.pinceau.largeur = 7;
    s.camera.recadrerTerrain(false);
    const q = s.promeneur.ou();
    s.pinceau.commencer(); s.pinceau.passer(partie.etat, { x: q.x, y: q.y }, { x: q.x, y: q.y + 60 }); s.pinceau.finirTrait(true); s.pinceau.suivre(partie.etat); s.version++;
    return { possible: s.pinceau.apercu.possible, resume: s.pinceau.apercu.resume };
  });
  verifier(terrain.possible, `de quoi acheter (${JSON.stringify(terrain)})`);
  await o.attendre(400);
  await k.clic('.outils .terminer');
  await o.attendre(300);
  const questionAchat = page.locator('.question-terrain');
  verifier(/^Acheter ce terrain \? Pour [\d\s]+ pièces Oui$/.test((await questionAchat.innerText()).replace(/\s+/g, ' ')) && (await t.etat()).simulation.pieces === 5000, `une question d’abord (${await questionAchat.innerText()})`);
  await photo('acheter-terrain');
  await k.clic('.outils .terminer');
  await o.attendre(300);
  verifier(!(await questionAchat.isVisible()) && (await t.etat()).simulation.pieces === 5000, 'toucher encore « Acheter » la retire');
  await k.clic('.outils .terminer');
  await taper(o, '.question-terrain .oui-cran');
  await o.attendre(500);
  verifier((await t.etat()).simulation.pieces < 4901 && !(await questionAchat.isVisible()), 'Oui achète');
  await o.contexte.close();
  console.log(`La maison en cases et en listes, et trois niveaux d’avance (${vue}).`);
}

/** Enlevé, démoli, puis Annuler : l'ouvrage revient en tracé, avec son prix, et rien ne se commande avant « Bâtir ». À temps, il revient bâti. */
async function rebatir(vue) {
  const o = await paysNeuf(vue, 'rebatir');
  const { t, m, lire, photo, autour, depart: d } = o;
  await campement(o);
  const hutte = { x: d.x + 10, y: d.y + 12 };
  const ouvrages = () => lire(() => window.jeu.session.partie.monde.simulation.chantiers.length);
  const etat = () => lire(() => { const { session: s } = window.jeu; return { trace: s.partie.enTrace, dit: s.message?.texte ?? '' }; });
  const haut = (nom) => o.page.locator(`.haut button[aria-label="${nom}"]`).click();
  const enlever = async () => {
    await t.main.section('maison');
    await lire(() => window.jeu.session.ouvrir(null));
    await autour(hutte, 5);
    await o.attendre(300);
    await (o.ordi ? t.toucher(await m(hutte.x, hutte.y)) : t.poser(await m(hutte.x, hutte.y)));
    await o.attendre(400);
    await o.page.locator('button:visible').filter({ hasText: /^(Enlever|Démolir|Supprimer)/ }).first().click();
    await o.attendre(300);
    if ((await o.huttes()) === 2) await o.page.locator('button:visible').filter({ hasText: /^Oui/ }).first().click();
    await o.attendre(300);
    verifier((await o.huttes()) === 1, 'la hutte est enlevée');
  };
  await enlever();
  await o.passer(2);
  await haut('Annuler');
  verifier((await o.huttes()) === 2 && !(await etat()).trace, 'à temps, elle revient bâtie');
  await o.passer(1);
  verifier(!(await ouvrages()), 'et rien n’est à refaire');
  await enlever();
  await o.passer(9);
  verifier((await o.huttes()) === 1 && !(await ouvrages()), 'neuf heures plus tard, elle est démolie');
  await haut('Annuler');
  await o.attendre(500);
  const e = await etat();
  verifier(e.trace && /touche Bâtir pour le remettre/.test(e.dit), `trop tard, elle revient en tracé, et c’est dit (${JSON.stringify(e)})`);
  verifier(/À rebâtir/.test(await o.page.locator('#jeu').innerText()), 'la barre dit ce que c’est');
  await autour(hutte, 5);
  await photo('a-rebatir');
  await o.passer(3);
  verifier(!(await ouvrages()), 'rien ne se commande tout seul');
  await t.bouton('Effacer le tracé', '.outils');
  verifier((await o.huttes()) === 1, 'effacée, elle s’en va');
  await haut('Refaire');
  await o.attendre(400);
  verifier((await o.huttes()) === 2 && (await etat()).trace, 'Refaire rend le tracé');
  await t.bouton('Bâtir', '.outils');
  await o.passer(0.5);
  verifier((await o.huttes()) === 2 && (await ouvrages()) === 1, 'Bâtir la commande');
  await photo('rebatie');
  // Le doigt déjà posé sur « Bâtir », le prix change : rien n'est pris, le nouveau prix se montre, et un second toucher bâtit.
  await t.main.section('maison');
  await lire(() => window.jeu.session.ouvrir(null));
  await enlever();
  await o.passer(9);
  await haut('Annuler');
  await o.attendre(500);
  verifier((await etat()).trace, 'elle revient encore en tracé');
  // Le prix montré est retenu à 1, comme s'il datait d'avant une démolition ; il se remet à jour pendant que le doigt appuie.
  const prix = () => lire(() => window.jeu.session.construire.aRebatir.bois);
  const vrai = await prix();
  await lire(() => { const { session: s } = window.jeu; s.construire.suivrePrix = () => false; s.construire.aRebatir = { bois: 1 }; s.version++; });
  await o.attendre(300);
  const bouton = await o.page.locator('.outils button').filter({ hasText: 'Bâtir' }).boundingBox();
  const la = { x: bouton.x + bouton.width / 2, y: bouton.y + bouton.height / 2 };
  const cdp = await o.page.context().newCDPSession(o.page);
  const appuyer = () => (o.ordi ? o.page.mouse.move(la.x, la.y).then(() => o.page.mouse.down()) : cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [la] }));
  const lever = () => (o.ordi ? o.page.mouse.up() : cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }));
  await appuyer();
  await lire(() => { delete window.jeu.session.construire.suivrePrix; });
  await o.page.waitForFunction((v) => window.jeu.session.construire.aRebatir.bois === v, vrai, { timeout: 5000 });
  await o.attendre(80);
  await lever();
  await o.attendre(400);
  verifier((await etat()).trace && !(await ouvrages()) && /prix a changé/.test((await etat()).dit), `le doigt déjà posé ne prend pas un prix qu'il n'a pas lu (${JSON.stringify(await etat())})`);
  await photo('prix-change');
  await appuyer();
  await o.attendre(60);
  await lever();
  await o.attendre(400);
  verifier(!(await etat()).trace, 'un second toucher bâtit');
  // La page fermée en pleine construction : le jeu se rouvre à la vitesse d'avant, et non en pause ; un tracé en cours n'y change rien.
  const vitesse = () => lire(() => window.jeu.session.partie.etat.horloge.vitesse);
  for (const trace of [false, true]) {
    await t.bouton('Agir', '.outils');
    await lire(() => window.jeu.session.partie.reglerVitesse(2));
    await t.main.section('maison');
    if (trace) {
      await lire((p) => { const { session: s } = window.jeu; s.prendreMur(); s.tiroir = null; s.toucher(s.camera.versEcran(p), { double: false }); s.toucher(s.camera.versEcran({ x: p.x + 3, y: p.y }), { double: false }); }, { x: hutte.x - 1, y: hutte.y + 5 });
      verifier((await etat()).trace, 'un mur est tracé');
    }
    verifier((await vitesse()) === 0, 'en Construire, le temps est arrêté');
    await o.recharger();
    verifier((await vitesse()) === 2, `rouvert, le temps court comme avant${trace ? ', un tracé étant en cours' : ''} (${await vitesse()})`);
  }
  console.log(`Ce qui est démoli revient en tracé (${vue}).`);
}

/** Creuser un canal, mener l'âne et la charrette, ouvrir la montagne. */
async function terre(vue) {
  const o = await paysNeuf(vue, 'terre');
  const { page, t, m, lire, photo, autour, depart: d } = o;
  const menu = (c, p) => lire(([x, q]) => { const { session: s } = window.jeu; s.changerOutil('agir'); s.recolte.derouler(x, q, s.camera.versEcran(q), false); s.roulette.tenue = false; }, [c, p]).then(() => o.attendre(500));
  await o.garnir();
  const chez = await o.monterMaison();
  verifier(await o.passer(24 * 14, () => !window.jeu.session.partie.etat.simulation.chantiers.length), 'la maison est faite');

  // Creuser : la barre, le tracé, ce qui n'est pas à soi, puis la fiche du tracé.
  await t.main.section('terrain');
  await photo('barre-terrain');
  await t.main.laCase('terrain', 'Creuser');
  await t.main.clic('.fort-k');
  const [x0, y0] = [d.x + (chez.x > d.x + 20 ? 4 : 26), d.y + 34];
  await autour({ x: x0 + 4, y: y0 }, 7);
  await o.peindre({ x: x0, y: y0 }, { x: x0 + 8, y: y0 });
  verifier(/\| (Fossé|Canal) : \d+/.test(await o.bandeau()), `ce qu’on creusera (${await o.bandeau()})`);
  await photo('creuser');
  await t.main.finir();
  verifier((await t.etat()).simulation.terrassement.projets.length === 1, 'le tracé est ouvert');
  await t.main.laCase('terrain', 'Creuser');
  await t.main.clic('.fort-k');
  await autour({ x: d.x + 20, y: d.y + 40 }, 7);
  await o.peindre({ x: d.x + 20, y: d.y + 37 }, { x: d.x + 20, y: d.y + 44 });
  await photo('pas-a-toi');
  verifier(await page.locator('.outils button', { hasText: 'Acheter' }).isVisible(), `proposer l’achat (${await o.bandeau()})`);
  // Acheté : payé une fois, même une journée plus tard ; « Retour » garde la terre ; Annuler et Refaire, dix fois, ne créent ni ne perdent rien.
  await lire(() => { const { partie } = window.jeu.session; const e = partie.etat; partie.vivre({ ...e, simulation: { ...e.simulation, pieces: 5000, terrainOffert: 0 } }); });
  const avoir = () => lire(() => { const e = window.jeu.session.partie.etat; const l = e.carte.possede.lignes; let n = 0; for (const x of l) for (let i = 0; i < x.length; i += 2) n += x[i + 1] - x[i]; return [e.simulation.pieces, n]; });
  const [bourse, sol] = await avoir();
  await t.bouton('Acheter', '.outils');
  await o.attendre(300);
  if (await page.locator('.question-terrain').isVisible()) await t.main.clic('.question-terrain .oui-cran');
  await o.attendre(300);
  const paye = await avoir();
  verifier(paye[0] < bourse && paye[1] > sol, `la terre est payée (${bourse} pièces et ${sol} m², puis ${paye})`);
  await photo('achete-pour-creuser');
  await t.main.clic('.outils .revenir');
  await o.passer(0.5);
  verifier((await avoir()).join() === paye.join(), `« Retour » et une demi-heure de plus n’y changent rien (${await avoir()})`);
  for (let i = 0; i < 10; i++) {
    await t.bouton('Annuler', '.haut');
    verifier((await avoir()).join() === [bourse, sol].join(), `Annuler rend tout, sans plus (${await avoir()})`);
    await t.bouton('Refaire', '.haut');
    verifier((await avoir()).join() === paye.join(), `Refaire reprend tout (${await avoir()})`);
  }
  await t.bouton('Agir', '.outils');
  await autour({ x: x0 + 4, y: y0 }, 7);
  const c = (await t.etat()).simulation.terrassement.projets[0].cases[3];
  await t.derouler(await m(c.x + 0.5, c.y + 0.5));
  verifier(/^(Fossé|Canal).*Effacer/.test(await t.crans()), `le tracé (${await t.crans()})`);
  await photo('trace');
  await t.cran('Continuer');
  verifier(await o.passer(24 * 6, () => window.jeu.session.partie.etat.simulation.terrassement.fosses.length + window.jeu.session.partie.etat.simulation.terrassement.canaux.length > 6), 'il creuse');
  await photo('creuse');

  // L'âne, puis la charrette.
  const { bete, charrette } = await lire(() => { const { attelage: a } = window.jeu.session.partie.etat.simulation; return { bete: a.betes[0], charrette: a.charrettes[0] }; });
  await autour(bete, 6);
  await lire(() => window.jeu.session.partie.reglerVitesse(0));
  await menu({ beteId: bete.id }, bete);
  verifier(/Ventre.*Forces.*abri/i.test(await t.crans()), `la bête (${await t.crans()})`);
  await photo('ane');
  await t.cran('L’attacher ailleurs');
  verifier(await page.locator('.offre-vie').isVisible(), 'où l’attacher');
  await photo('ou-attacher');
  await t.toucher(await m(bete.x + 3, bete.y + 2));
  await o.attendre(300);
  verifier(!(await lire(() => window.jeu.session.recolte.pointage)), 'l’endroit est choisi');
  // On l'y mène : en chemin, dans Construire, elle ne répond pas.
  await lire(() => window.jeu.session.partie.reglerVitesse(2));
  const menee = await page.waitForFunction(() => { const { partie } = window.jeu.session; const b = partie.etat.simulation.attelage.betes[0]; if (!b.meneur || Math.hypot(b.x - b.piquet.x, b.y - b.piquet.y) < 0.5) return null; partie.reglerVitesse(0); return { x: b.x, y: b.y }; }, null, { polling: 'raf', timeout: 240000 });
  const laBete = await menee.jsonValue();
  await sourdEnConstruire(o, 'une bête que l’on mène', laBete, true);
  await t.bouton('Agir', '.outils');
  // La caravane, encore pleine, dit pourquoi elle ne roule pas ; vidée, elle devient une charrette.
  await autour(charrette, 7);
  await menu({ caravane: true }, charrette);
  verifier(/Conduire/.test(await t.crans()), `la caravane (${await t.crans()})`);
  await photo('caravane');
  await t.aCote();
  await lire(() => { const { partie } = window.jeu.session; const e = partie.etat; const { caravane, ...simulation } = e.simulation; partie.h = { ...partie.h, present: { ...e, exterieurs: e.exterieurs.filter((x) => x.id !== caravane?.objetId), simulation: { ...simulation, stocks: simulation.stocks.map((s) => { if (s.objetId !== caravane?.objetId) return s; const { objetId, ...reste } = s; return { ...reste, genre: 'sol' }; }) } } }; });
  await o.attendre(600);
  {
    await autour(charrette, 7);
    await menu({ charretteId: charrette.id }, charrette);
    verifier(/^Charrette.*Conduire.*Charger/.test(await t.crans()), `la charrette (${await t.crans()})`);
    await photo('charrette');
    await t.cran('Conduire');
    await t.toucher(await m(charrette.x + 4, charrette.y + 4));
    await lire(() => window.jeu.session.montrerFile(true));
    await o.attendre(600);
    await t.deplierFile('suite');
    verifier(/Conduire la charrette/.test(await page.locator('.carte-file').innerText()), `dans ce qu’il fait (${await page.locator('.carte-file').innerText()})`);
    await photo('conduire');
    await lire(() => window.jeu.session.montrerFile(false));
  }
  await lire(() => window.jeu.session.ouvrirRoyaume('Commerce'));
  await o.attendre(700);
  // À son étal, un onglet ; sinon, une rangée à déplier.
  await page.locator('.royaume :is([data-cle="sens/betes"], [data-cle="rangee/il-vendra"])').click();
  await o.attendre(300);
  verifier(/Âne[\s\S]*Cheval[\s\S]*Charrette/.test(await page.locator('.royaume').innerText()), 'les bêtes à l’étal');
  await page.waitForFunction(() => { const e = [...document.querySelectorAll('.royaume b, .royaume span')].find((x) => x.textContent.includes('Cheval') && x.offsetParent); e?.scrollIntoView({ block: 'nearest' }); return !!e; }, null, { timeout: 10000 });
  await photo('etal');
  await lire(() => document.querySelector('.royaume .retour').click());

  // La montagne.
  const roche = await lire((q) => {
    const { session: s } = window.jeu;
    for (let r = 10; r < 200; r += 3) for (let k = 0; k < 48; k++) {
      const p = { x: q.x + 20 + Math.cos((k * Math.PI) / 24) * r, y: q.y + 20 + Math.sin((k * Math.PI) / 24) * r };
      s.recolte.choisir({ roche: p }, p);
      if (s.recolte.lire()?.lignes.some((l) => l.id === 'roche-galerie' && l.sorte === 'proposee')) return p;
    }
    return null;
  }, d);
  verifier(roche, 'une montagne à ouvrir');
  await autour(roche, 9);
  await menu({ roche }, roche);
  verifier(/^Montagne.*Sonder la roche.*Ouvrir une mine/.test(await t.crans()), `la montagne (${await t.crans()})`);
  await photo('montagne');
  await t.aCote();
  // Sa terre jusqu'au pied de la montagne, puis une vraie galerie.
  await lire(([p, q]) => {
    const { session: s } = window.jeu; const { partie } = s; const e = partie.etat;
    partie.h = { ...partie.h, present: { ...e, simulation: { ...e.simulation, pieces: 1e6 } } };
    s.changerOutil('terrain'); s.pinceau.choisirTravail('agrandir'); s.pinceau.largeur = 7;
    s.pinceau.commencer(); s.pinceau.passer(partie.etat, { x: q.x + 20, y: q.y + 20 }, p); s.pinceau.finirTrait(true); s.pinceau.suivre(partie.etat); s.validerPinceau(); s.repondreAchat(true); s.changerOutil('agir');
  }, [roche, d]);
  await o.attendre(500);
  await menu({ roche }, roche);
  await t.cran('Ouvrir une mine');
  await o.peindre({ x: roche.x - 3, y: roche.y }, { x: roche.x + 3, y: roche.y });
  await photo('mine-refusee');
  await lire(([p, q]) => {
    const { session: s } = window.jeu; const { etat } = s.partie; const l = Math.hypot(p.x - q.x - 20, p.y - q.y - 20); const [ux, uy] = [(p.x - q.x - 20) / l, (p.y - q.y - 20) / l];
    // On part du dernier pas sur sa terre, vers la montagne.
    for (let k = -14; k <= 4; k++) { s.pinceau.vider(); s.pinceau.commencer(); s.pinceau.passer(etat, { x: p.x + ux * k, y: p.y + uy * k }, { x: p.x + ux * (k + 6), y: p.y + uy * (k + 6) }); s.pinceau.finirTrait(true); s.pinceau.suivre(etat); if (s.pinceau.apercu.possible) break; }
    s.version++;
  }, [roche, d]);
  await o.attendre(500);
  verifier(/\| Mine : \d+/.test(await o.bandeau()), `ce que donnera la mine (${await o.bandeau()})`);
  await photo('mine');
  await t.main.finir();
  verifier((await t.etat()).simulation.chantiers.some((x) => x.genre === 'roche'), 'la mine est un chantier');
  await photo('mine-validee');
  await lire(() => window.jeu.session.changerOutil('agir'));
  await menu({ roche }, roche);
  verifier(await page.locator('.roulette').isVisible(), 'un petit menu est ouvert');
  await lire(() => window.jeu.session.ouvrirRoyaume('Commerce'));
  await o.attendre(500);
  verifier(!(await page.locator('.roulette').isVisible()), 'il se ferme sous la page Royaume');
  await photo('commerce');
  await o.contexte.close();
  console.log(`On creuse, on attelle et l’on ouvre la montagne (${vue}).`);
}

/** La lettre du seigneur : annoncée, lue, et son bon dépensé au pinceau. */
async function lettre(vue) {
  // On arrive : le récit d'abord, le temps attend, un seul bouton.
  const o = await paysNeuf(vue, 'lettre', async (p, tel) => {
    const texte = (await p.locator('.parchemin').innerText()).replace(/\s+/g, ' ');
    verifier(/Mon arrivée.*Tu as quitté ton village.*tout est à faire/.test(texte) && (await p.locator('.parchemin button').count()) === 1, `le récit (${texte})`);
    const h = (await tel.etat()).horloge.heure;
    await tel.attendre(1200);
    verifier((await tel.etat()).horloge.heure === h, 'le temps attend');
    const b = await p.locator('.parchemin').boundingBox();
    const { width, height } = p.viewportSize();
    verifier(b.x >= 0 && b.y >= 0 && b.x + b.width <= width && b.y + b.height <= height, 'le parchemin tient dans l’écran');
    await p.screenshot({ path: join(sortie, `lettre-${vue}-00-recit.png`) });
    await p.locator('.parchemin .principal', { hasText: 'Décharger ma caravane' }).click();
    await tel.attendre(700);
    verifier((await p.locator('.invite').isVisible()) && (await tel.etat()).horloge.vitesse === 1, 'le panneau de départ suit, et le temps reprend');
  });
  const { page, t, lire, photo, autour, depart: d } = o;
  // Installé, un messager vient : on le voit arriver, et rien ne s'annonce avant qu'il ait remis la lettre.
  await o.monterMaison();
  verifier(!(await page.locator('.annonce-lettre').isVisible()), 'pas de lettre avant d’être installé');
  verifier(await o.passer(24 * 12, () => window.jeu.session.partie.etat.simulation.personnes.some((p) => p.visite?.etape === 'aller')), 'un messager se met en route');
  await lire(() => window.jeu.session.partie.reglerVitesse(0));
  await o.attendre(900);
  verifier(!(await page.locator('.annonce-lettre').isVisible()), 'rien ne s’annonce avant la remise');
  // Là où on le voit : entre deux minutes, il est déjà plus loin que sa dernière position notée.
  const lui = () => lire(() => { const { session: s } = window.jeu; const p = s.partie.etat.simulation.personnes.find((x) => x.visite); return s.recolte.ouEst(p.id); });
  const viser = async () => { await autour(await lui(), 7); return t.m(...Object.values(await lui())); };
  // En marche, à vitesse normale puis rapide : le doigt qui se pose sur lui le garde.
  for (const v of [1, 3]) {
    await autour(await lui(), 7);
    await lire((x) => window.jeu.session.partie.reglerVitesse(x), v);
    await o.attendre(300);
    const p = await lire(() => { const { session: s } = window.jeu; const q = s.recolte.ouEst(s.partie.etat.simulation.personnes.find((x) => x.visite).id); s.poseDoigt(s.camera.versEcran(q)); return { ...s.camera.versEcran(q), x0: q.x, y0: q.y }; });
    await o.attendre(480);
    await lire((q) => window.jeu.session.toucherLong(q), { x: p.x, y: p.y });
    const alors = await lui();
    verifier(/Aller à sa rencontre/.test(await t.crans()), `le messager en marche, à ×${v}, ${Math.hypot(alors.x - p.x0, alors.y - p.y0).toFixed(1)} m plus loin (${await t.crans()})`);
    console.log(`  à ×${v}, il avait fait ${Math.hypot(alors.x - p.x0, alors.y - p.y0).toFixed(1)} m sous le doigt`);
    await t.aCote();
  }
  await lire(() => window.jeu.session.partie.reglerVitesse(0));
  await o.attendre(300);
  await t.derouler(await viser());
  verifier(/Aller à sa rencontre/.test(await t.crans()), `le messager (${await t.crans()})`);
  await photo('messager');
  await t.aCote();
  await lire(() => window.jeu.session.partie.reglerVitesse(1));
  verifier(await o.passer(24 * 2, () => window.jeu.session.partie.etat.simulation.lettres.some((l) => l.recue !== undefined)), 'il a remis la lettre');
  await page.waitForSelector('.annonce-lettre:visible', { timeout: 8000 });
  // L'alerte du foyer est là aussi, derrière « Suivant » : elle ne cache pas la lettre, ni le panneau des débuts.
  verifier(await lire(() => window.jeu.session.recolte.aPoser?.type === 'foyer' && !!document.querySelector('.autres-annonces')?.offsetParent), `le foyer attend derrière la lettre (${await lire(() => JSON.stringify([window.jeu.session.recolte.grave, document.querySelector('.autres-annonces')?.textContent]))})`);
  await photo('annonce');
  // Une proposition (la pioche cassée et son bouton) ne la cache pas non plus, ni une alerte grave.
  const devant = (offre, grave) => lire(async ([q, g]) => {
    const { session: s } = window.jeu;
    const avant = [s.recolte.offre, s.recolte.grave, s.partie.etat.horloge.vitesse];
    s.partie.reglerVitesse(0);
    // Les alertes ne se relisent pas pendant ces deux images, même sur une machine lente.
    s.recolte.suivre = () => {};
    [s.recolte.offre, s.recolte.grave] = [q, g];
    s.version++;
    await new Promise((f) => requestAnimationFrame(() => requestAnimationFrame(f)));
    const vus = ['.annonce-lettre', '.offre-vie', '.alerte-grave', '.autres-annonces'].map((x) => !!document.querySelector(x)?.offsetParent);
    delete s.recolte.suivre;
    [s.recolte.offre, s.recolte.grave] = avant;
    s.partie.reglerVitesse(avant[2]);
    s.version++;
    return vus.join();
  }, [offre, grave]);
  const pioche = { cle: 'outil:pioche', texte: 'Ta pioche a cassé.', bouton: 'Tailler un outil de bois' };
  verifier((await devant(pioche, null)) === 'true,false,false,true', 'la lettre passe devant une proposition');
  const avecGrave = await devant(pioche, { id: 'nourriture', niveau: 'grave', phrase: 'Tu n’as plus rien à manger.' });
  verifier(avecGrave === 'true,false,true,true', `la lettre se voit avec une alerte grave (${avecGrave})`);
  await o.attendre(600);
  await (o.ordi ? page.locator('.annonce-lettre').click() : page.locator('.annonce-lettre').tap());
  await page.waitForSelector('.parchemin');
  verifier(/400 mètres carrés gratuits/.test(await page.locator('.parchemin').innerText()) && !/On m’a dit ton courage/.test(await page.locator('.parchemin').innerText()), 'ce que la lettre donne d’abord, son texte replié');
  await photo('lettre');
  await (o.ordi ? page.locator('.lire-lettre').click() : page.locator('.lire-lettre').tap());
  await o.attendre(300);
  const [papier, dedans] = [await page.locator('.parchemin').boundingBox(), await page.locator('.corps-lettre').boundingBox()];
  verifier(/On m’a dit ton courage/.test(await page.locator('.parchemin').innerText()) && papier.y >= 0 && papier.y + papier.height <= page.viewportSize().height && papier.width <= 421 && dedans.height > 90, `« Lire la lettre » la déplie, et tout tient (${JSON.stringify([papier, dedans])})`);
  await photo('lettre-ouverte');
  const [h0] = await lire(() => [window.jeu.session.partie.etat.horloge.heure]);
  await o.attendre(900);
  verifier((await t.etat()).horloge.heure !== h0, 'le temps continue');
  await page.locator('.parchemin .principal').click();
  await o.attendre(500);
  verifier((await lire(() => window.jeu.session.outil)) === 'terrain' && !(await page.locator('.parchemin').count()), '« Choisir ma terre » ouvre le pinceau');
  verifier((await t.etat()).simulation.lettres[0].lue, 'la lettre est lue');
  await autour({ x: d.x + 42, y: d.y + 20 }, 10);
  await o.peindre({ x: d.x + 39, y: d.y + 18 }, { x: d.x + 48, y: d.y + 18 });
  await o.peindre({ x: d.x + 39, y: d.y + 21 }, { x: d.x + 48, y: d.y + 21 });
  verifier(/avec ton bon, il en reste/.test(await o.bandeau()), `le bon paie (${await o.bandeau()})`);
  await photo('bon');
  const compte = () => lire(() => { const { simulation: s } = window.jeu.session.partie.etat; return [Math.round(s.terrainOffert), Math.round(s.pieces)]; });
  const avant = await compte();
  await t.main.finir();
  const apres = await compte();
  verifier(apres[0] < avant[0] && apres[1] === avant[1], `le bon est entamé, pas les pièces (${avant} puis ${apres})`);
  await t.bouton('Annuler', '.haut');
  verifier(String(await compte()) === String(avant), 'annuler rend le bon');
  await t.bouton('Refaire', '.haut');
  verifier(String(await compte()) === String(apres), 'refaire le reprend');
  // Elle se relit depuis la page Royaume, et le récit aussi.
  await t.bouton('Royaume', '.outils');
  await toucherCle(o, 'rangee/lettres');
  await page.locator('.royaume .ligne-r', { hasText: 'Mon arrivée' }).locator('.geste-r').click();
  await page.waitForSelector('.parchemin');
  verifier(/quitté ton village/.test(await page.locator('.parchemin').innerText()), 'le récit se relit');
  await page.keyboard.press('Escape');
  await o.attendre(300);
  await page.locator('.royaume .ligne-r', { hasNotText: 'Mon arrivée' }).locator('.geste-r', { hasText: 'Relire' }).click();
  await page.waitForSelector('.parchemin');
  await photo('relue');
  await page.keyboard.press('Escape');
  await o.attendre(200);
  verifier(!(await page.locator('.parchemin').count()) && (await page.locator('.royaume').isVisible()), 'Échap ferme la lettre, pas la page');
  await o.contexte.close();
  console.log(`La lettre s’annonce, se lit et paie la terre (${vue}).`);
}

/** Deux huttes et des vivres : de quoi loger quelqu'un. */
async function campement(o) {
  const { t, autour, lire, depart: d } = o;
  await o.garnir();
  await o.prendreHutte();
  await o.attendre(300);
  for (const dx of [10, 15]) {
    await autour({ x: d.x + dx, y: d.y + 12 });
    await t.toucher(await o.m(d.x + dx, d.y + 12));
  }
  await t.main.finir();
  verifier((await o.huttes()) === 2, 'deux huttes sont posées');
  await t.bouton('Agir', '.outils');
  verifier(await o.passer(120, () => !window.jeu.session.partie.etat.simulation.chantiers.length), 'les huttes sont bâties');
  await lire(() => window.jeu.session.ouvrir(null));
}
/**
 * Touche ce bouton de la page Royaume, une fois la page posée : juste après un changement d'écran elle glisse encore, et sur une machine
 * chargée ce glissement dure ; viser à ce moment-là, c'est toucher à côté. Puis vérifie que le clic est bien arrivé sur ce bouton. Un geste
 * que le navigateur a perdu avant la page se refait, et c'est dit ; un clic reçu ne se refait jamais.
 */
async function toucherRecu(o, cle, geste) {
  await o.page.waitForFunction(() => { const c = document.querySelector('.royaume .contenu'); return c.children.length === 1 && !c.getAnimations({ subtree: true }).some((a) => a.playState !== 'finished'); }, null, { timeout: 15000 });
  for (let k = 0; ; k++) {
    await o.lire(() => { window.clicRecu = null; addEventListener('click', (e) => { window.clicRecu = e.target.closest?.('[data-cle]')?.dataset.cle ?? `${e.target.tagName} ${e.target.className}`; }, { capture: true, once: true }); });
    await geste();
    if (await o.page.waitForFunction(() => window.clicRecu !== null, null, { timeout: 3000 }).then(() => true, () => false)) {
      const recu = await o.lire(() => window.clicRecu);
      return verifier(recu === cle, `toucher « ${cle} » (le clic est arrivé sur « ${recu} »)`);
    }
    verifier(k < 2, `« ${cle} » : le toucher arrive jusqu’à la page`);
    remarques.add(`Le navigateur a perdu un toucher (${cle})`);
  }
}
/**
 * Touche un bouton de la page Royaume par sa clé. Cherché et amené à l'écran d'un seul coup : la page se redessine chaque seconde, et un
 * bouton tenu d'un appel à l'autre pouvait être l'ancien, qui ne fait plus rien défiler.
 */
const toucherCle = (o, cle) => toucherRecu(o, cle, async () => {
  const r = await o.lire((c) => { const b = document.querySelector(`.royaume [data-cle="${c}"]`); if (!b) return null; b.scrollIntoView({ block: 'center', behavior: 'instant' }); const q = b.getBoundingClientRect(); return { x: q.x + q.width / 2, y: q.y + q.height / 2 }; }, cle);
  verifier(r, `un bouton « ${cle} » dans la page Royaume`);
  await o.t.toucher(r);
});
/** Une page de Royaume : le bouton du bas ouvre sa bulle, et l'on y choisit la page. Dans la rubrique où l'on est, c'est le nom de la page qui l'ouvre : son bouton fermerait Royaume. */
const versPage = async ({ page, ordi, attendre }, rubrique, nom) => {
  const bas = page.locator('.royaume .onglets button', { hasText: rubrique });
  const ici = (await bas.getAttribute('aria-pressed')) === 'true';
  // Un écran intérieur n'a pas ce nom : on en sort d'abord.
  if (ici && !(await page.locator('.royaume .nom-page-r').count())) { await page.keyboard.press('Escape'); await attendre(300); }
  for (const b of [ici ? page.locator('.royaume .nom-page-r') : bas, page.locator('.bulle-r button').filter({ hasText: new RegExp(`^${nom}$`) })]) {
    await (ordi ? b.click() : b.tap());
    await attendre(300);
  }
};
/** Le milieu d'un carré de 44 pixels où l'on touche la carte du pays, à côté d'une petite carte ; null : il n'y en a pas. `sur` : 'eux', sur la terre de la famille ouverte ; 'personne', chez aucune autre famille. */
const placeACote = (o, sur = null) => o.lire((x) => {
  const { session: s } = window.jeu;
  const carte = document.querySelector('.carte-gens:not([hidden])').getBoundingClientRect();
  const libre = (a, b) => document.elementFromPoint(a, b)?.classList.contains('scene');
  let mieux = null;
  for (let b = 22; b <= innerHeight - 22; b += 6) for (let a = 22; a <= innerWidth - 22; a += 6) {
    if (![[0, 0], [-22, -22], [22, -22], [-22, 22], [22, 22], [0, -22], [0, 22], [-22, 0], [22, 0]].every(([i, j]) => libre(Math.min(innerWidth - 1, a + i), Math.min(innerHeight - 1, b + j)))) continue;
    const chez = x && s.familles.sous(s.camera.versMonde({ x: a, y: b }));
    if (x === 'eux' ? chez !== s.familles.carte?.id : chez && chez !== s.familles.carte?.id) continue;
    const loin = Math.hypot(a - (carte.left + carte.right) / 2, b - (carte.top + carte.bottom) / 2);
    if (!mieux || loin < mieux.loin) mieux = { x: a, y: b, loin };
  }
  return mieux;
}, sur);
/** Fermer une petite carte comme le joueur : elle n'a pas de croix, on touche à côté. */
const fermerCarte = async (o, sur = 'personne') => {
  const p = await placeACote(o, sur);
  verifier(p, 'il y a où toucher à côté de la carte');
  await o.t.toucher(p);
  await o.attendre(450);
  verifier(!(await o.page.locator('.carte-gens:visible').count()), 'toucher à côté la ferme');
};
const taper = (o, quoi) => (o.ordi ? o.page.locator(quoi).first().click() : o.page.locator(quoi).first().tap()).then(() => o.attendre(450));

async function gens(vue) {
  const o = await paysNeuf(vue, 'gens');
  const { page, t, m, lire, photo, autour, depart: d } = o;
  await campement(o);
  /** Tenir le doigt sur quelqu'un, où qu'il soit en ce moment ; le temps s'arrête pour bien viser. */
  const tenir = async (id) => {
    await lire(() => window.jeu.session.partie.reglerVitesse(0));
    const p = await lire((x) => { const { session: s } = window.jeu; const g = s.partie.etat.simulation.personnes.find((q) => q.id === x); return { x: g.x, y: g.y }; }, id);
    await autour(p, 6);
    await t.derouler(await m(p.x, p.y));
    await lire(() => window.jeu.session.partie.reglerVitesse(1));
  };
  verifier(await o.passer(24 * 12, () => window.jeu.session.partie.etat.simulation.personnes.some((p) => p.venue?.etape === 'attendre')), 'un journalier se présente');
  await o.attendre(1500);
  await page.waitForSelector('.annonce-visiteur:visible', { timeout: 15000 });
  // Le marchand peut être là le même jour : chacun son tour.
  if (/marchand/.test(await page.locator('.annonce-visiteur').innerText())) {
    await taper(o, '.annonce-visiteur');
    await o.attendre(1200);
    await lire(() => window.jeu.session.roulette.fermer());
    await page.locator('.annonce-visiteur:visible', { hasText: 'cherche du travail' }).waitFor({ timeout: 15000 });
  }
  await photo('annonce');
  // Depuis Construire, ni toi, ni celui qui attend, ni l'âne ne répondent.
  const ou = await lire(() => { const { simulation: s } = window.jeu.session.partie.etat; const q = (x) => x && { x: x.x, y: x.y }; return { moi: q(s.personnes.find((p) => p.id === 'joueur')), lui: q(s.personnes.find((p) => p.venue?.etape === 'attendre')), ane: q(s.attelage?.betes[0]) }; });
  await sourdEnConstruire(o, 'mon personnage', ou.moi, true);
  await photo('personne-ne-repond');
  await sourdEnConstruire(o, 'un journalier', ou.lui);
  if (ou.ane) await sourdEnConstruire(o, 'l’âne', ou.ane);
  await t.bouton('Agir', '.outils');
  await lire(() => window.jeu.session.partie.reglerVitesse(1));
  await page.waitForSelector('.annonce-visiteur:visible', { timeout: 15000 });
  await taper(o, '.annonce-visiteur');
  await page.waitForSelector('.roulette:visible', { timeout: 8000 });
  verifier(/Cherche du travail.*L’engager.*Lui offrir un salaire.*Détails/i.test(await t.crans()), `le journalier (${await t.crans()})`);
  await photo('journalier');
  await t.cran('L’engager');
  verifier(await o.passer(12, () => window.jeu.session.partie.etat.simulation.personnes.some((p) => p.statut === 'solde')), 'il est engagé');
  const qui = await lire(() => { const p = window.jeu.session.partie.etat.simulation.personnes.find((x) => x.statut === 'solde'); return { id: p.id, nom: p.nom }; });
  const lui = () => lire((id) => window.jeu.session.partie.etat.simulation.personnes.find((p) => p.id === id), qui.id);
  await tenir(qui.id);
  verifier(/, \d+ ans.*Lui montrer un travail.*Ses travaux de chaque jour.*Le renvoyer.*Viens ici/.test(await t.crans()), `l’ouvrier (${await t.crans()})`);
  await photo('ouvrier');

  // Lui montrer un travail sur la carte.
  await t.cran('Lui montrer un travail');
  verifier((await page.locator('.dictee').innerText()).includes(`Montre à ${qui.nom}`), 'le petit panneau guide');
  const arbre = await lire((id) => {
    const { session: s } = window.jeu;
    const { x: px, y: py } = s.partie.etat.simulation.personnes.find((x) => x.id === id);
    for (let r = 1; r < 40; r += 0.6) for (let a = 0; a < 6.28; a += 0.8 / r) {
      const q = { x: px + r * Math.cos(a), y: py + r * Math.sin(a) };
      const c = s.recolte.sous(q, 0);
      if (!c?.sauvageId || !s.recolte.derouler(c, q, { x: 0, y: 0 }, false)) continue;
      const oui = s.recolte.lire()?.lignes.some((l) => l.id === 'couper' && l.sorte === 'proposee');
      s.roulette.fermer();
      if (oui) return q;
    }
    return null;
  }, qui.id);
  verifier(arbre, 'un arbre à lui montrer');
  await autour(arbre);
  await t.derouler(await m(arbre.x, arbre.y));
  verifier((await t.crans()).includes(`pour ${qui.nom}`), `la barre s’adresse à lui (${await t.crans()})`);
  await photo('montrer');
  await t.cran('Couper');
  verifier((await lui()).ordres.length === 1, 'l’ordre est à lui');
  await taper(o, '.dictee button:visible >> nth=-1');
  verifier(!(await page.locator('.dictee').isVisible()), '« C’est tout » termine');

  // Ses travaux de chaque jour, dans un coin choisi au doigt.
  await t.bouton('Royaume', '.outils');
  await versPage(o, 'Gens', 'Mes gens');
  await photo('onglet');
  await page.locator(`[data-cle="gens-fiche/${qui.id}"]`).click();
  await photo('sa-fiche');
  await page.locator(`[data-cle="travaux/${qui.id}"]`).click();
  await page.locator('[data-cle="rangee/choisir/travail"]').click();
  await page.locator('[data-cle="rangee/categorie/bois"]').click();
  await photo('categories');
  // Couper du bois se fait quelque part : la carte s'ouvre pour peindre où.
  await page.locator('[data-cle="plus/bois"]').click();
  await o.attendre(900);
  verifier(!(await page.locator('.royaume').isVisible()) && (await page.locator('.dictee').isVisible()), 'la page laisse voir la carte');
  await photo('coin-vide');
  const c = { x: d.x + 20, y: d.y + 20 };
  await o.peindre(c, { x: c.x + 14, y: c.y });
  verifier(/^\d+ m² peints\. (\d+ chose|Rien)/.test((await page.locator('.dictee span[role="status"]').innerText()).replace(/\s+/g, ' ')), `la zone se mesure (${await page.locator('.dictee').innerText()})`);
  await photo('coin');
  await taper(o, '.dictee button:text-is("Choisir cette zone")');
  verifier(/Dans sa zone, \d+\s?m²/.test(await page.locator('.royaume').innerText()), 'la zone est dans la liste');
  await photo('travaux');
  await page.locator('[data-cle="donner"]').click();
  await o.attendre(300);
  const z = ((await lui()).consignesEnAttente?.liste ?? (await lui()).consignes)[0]?.zone;
  verifier(z?.cases?.length > 0 && z.rayon > 6, `il a sa zone (${JSON.stringify(z)})`);
  await page.keyboard.press('Escape');
  await o.attendre(300);
  if (await page.locator('.royaume').isVisible()) await page.locator('.royaume .retour').click();

  // Un babillard, puis un avis cloué.
  await t.main.section('ateliers');
  await t.main.modele('Babillard');
  await o.attendre(300);
  const chariot = await lire(() => { const { caravane: c } = window.jeu.session.partie.etat.simulation; return { x: c.x, y: c.y }; });
  const b = { x: d.x + (chariot.x > d.x + 20 ? 10 : 30), y: d.y + (chariot.y > d.y + 20 ? 22 : 30) };
  await autour(b);
  await photo('babillard-en-main');
  await o.poser(b);
  verifier(await lire(() => window.jeu.session.partie.etat.exterieurs.some((e) => e.type === 'babillard')), 'un babillard est posé');
  await t.bouton('Agir', '.outils');
  verifier(await o.passer(24 * 5, () => !window.jeu.session.partie.etat.simulation.chantiers.length), 'le babillard est bâti');
  const panneau = async () => {
    await lire(() => window.jeu.session.partie.reglerVitesse(0));
    await autour(b);
    await t.derouler(await m(b.x, b.y - 0.3));
    await lire(() => window.jeu.session.partie.reglerVitesse(1));
  };
  await panneau();
  verifier(/Babillard.*Aucun avis.*Écrire un avis/.test(await t.crans()), `le babillard (${await t.crans()})`);
  await t.cran('Écrire un avis');
  await page.locator('[data-cle="avis-plus/bois"]').click();
  await page.locator('[data-cle="permanent/1"]').click();
  await photo('avis');
  await page.locator('[data-cle="preparer"]').click();
  await o.attendre(300);
  verifier((await t.etat()).simulation.avis.length === 1, 'l’avis est écrit');
  await photo('panneau');
  await page.locator('.royaume .retour').click();
  await o.attendre(300);
  await panneau();
  // Le personnage va la clouer de lui-même ; « Afficher » se vérifie dans les tests.
  verifier(/Couper du bois : (À clouer|Affiché)/.test(await t.crans()), `l’avis attend (${await t.crans()})`);
  await t.aCote();
  verifier(await o.passer(48, () => window.jeu.session.partie.etat.simulation.avis[0]?.etat === 'affiche'), 'la feuille est clouée');
  await panneau();
  await photo('babillard-affiche');
  await t.cran('Détails');
  verifier((await page.locator('.royaume .onglets [aria-pressed="true"]').innerText()).trim() === 'Gens', 'Détails ouvre Gens');
  await page.locator('.royaume .retour').click();
  // Le renvoyer : il faut être près de lui, et confirmer.
  await tenir(qui.id);
  await t.cran('Le renvoyer');
  verifier(/Renvoyer .* \?/.test(await page.locator('.royaume').innerText()), 'on demande avant de renvoyer');
  verifier((await lire((x) => window.jeu.session.partie.etat.simulation.personnes.find((q) => q.id === x).statut, qui.id)) === 'solde', 'tant qu’on n’a pas dit oui, il reste');
  await page.locator(`[data-cle="renvoyer/${qui.id}"]`).click();
  verifier(!(await page.locator(`[data-cle="oui/renvoyer/${qui.id}"]`).count()), 'toucher encore « Renvoyer » referme la question');
  await page.locator('.royaume .retour').click();
  const garde = await lire(() => JSON.stringify([window.jeu.session.partie.etat.simulation.avis.length, window.jeu.session.partie.etat.simulation.personnes.length]));
  await o.recharger();
  verifier((await lire(() => JSON.stringify([window.jeu.session.partie.etat.simulation.avis.length, window.jeu.session.partie.etat.simulation.personnes.length]))) === garde, 'tout est gardé après un rechargement');
  await o.contexte.close();
  console.log(`On engage, on commande et on affiche (${vue}).`);
}

async function commerce(vue) {
  const o = await paysNeuf(vue, 'commerce');
  const { page, t, lire, photo } = o;
  await o.garnir();
  await t.bouton('Royaume', '.outils');
  await versPage(o, 'Argent', 'Commerce');
  verifier(/Il passe (dans \d+ jours|demain)/.test(await page.locator('.royaume').innerText()), 'l’onglet dit quand il vient');
  await photo('attente');
  await page.locator('.royaume .retour').click();
  await t.bouton('Agir', '.outils');
  verifier(await o.passer(24 * 6, () => window.jeu.session.partie.etat.simulation.personnes.some((p) => p.etal?.etape === 'tenir')), 'le marchand s’installe');
  await sourdEnConstruire(o, 'le marchand', await lire(() => { const { x, y } = window.jeu.session.partie.etat.simulation.personnes.find((p) => p.etal); return { x, y }; }), true);
  await t.bouton('Agir', '.outils');
  await lire(() => window.jeu.session.partie.reglerVitesse(1));
  await o.attendre(1500);
  await page.waitForSelector('.annonce-visiteur:visible', { timeout: 15000 });
  verifier(/marchand/.test(await page.locator('.annonce-visiteur').innerText()), 'il est annoncé');
  await photo('annonce');
  // Un peu plus loin, pour avoir à marcher.
  await lire(() => { const { partie } = window.jeu.session; const e = partie.etat; const { personnes } = e.simulation; const q = personnes.find((p) => p.etal); partie.vivre({ ...e, simulation: { ...e.simulation, personnes: personnes.map((p) => (p.id === 'joueur' ? { ...p, x: q.x - 22, y: q.y, chemin: [], ordres: [], activite: { genre: 'oisif', etape: 'faire' } } : p)) } }); });
  await taper(o, '.annonce-visiteur');
  await page.waitForSelector('.roulette:visible', { timeout: 8000 });
  verifier(/Vendre et acheter.*Détails/.test(await t.crans()), `le marchand (${await t.crans()})`);
  await photo('marchand');
  await t.cran('Vendre et acheter');
  await o.attendre(300);
  verifier(!(await page.locator('.royaume').isVisible()), 'rien ne s’ouvre avant qu’il arrive');
  await photo('en-chemin');
  await page.waitForSelector('.royaume:visible', { timeout: 60000 });
  verifier(/Il reste jusqu/.test(await page.locator('.royaume').innerText()), 'Commerce s’ouvre à l’arrivée');
  await o.attendre(700);
  await page.locator('[data-cle="offre/vendre/bois"]').click();
  await page.locator('[data-cle="vendre/bois/champ"]').fill('30');
  await page.locator('[data-cle="vendre/bois/champ"]').press('Enter');
  await o.attendre(300);
  await photo('vendre');
  const pieces = () => lire(() => window.jeu.session.partie.etat.simulation.pieces);
  await page.waitForFunction(() => /Tu reçois \d+/.test(document.querySelector('.total-r')?.textContent ?? ''), null, { timeout: 5000 }).catch(() => {});
  const compte = (await page.locator('.total-r').innerText()).replace(/\s+/g, ' ');
  const dit = Number(/Tu reçois (\d+)/.exec(compte)?.[1]);
  const avant = await pieces();
  verifier((await page.locator('.pastille-r').innerText()) === '30', 'la case dit combien on en a pris');
  await page.locator('[data-cle="conclure"]').click();
  await o.attendre(400);
  verifier(dit > 0 && Math.abs((await pieces()) - avant - dit) < 0.01, `le compte est exact (« ${compte} », ${(await pieces()) - avant})`);
  await page.locator('[data-cle="sens/acheter"]').click();
  await page.locator('[data-cle^="offre/acheter/"]').first().click();
  await page.locator('[data-cle^="acheter/"][data-cle$="/plus"]').click();
  await o.attendre(300);
  await photo('acheter');
  await page.locator('[data-cle="conclure"]').click();
  await o.attendre(400);
  await page.locator('.royaume .retour').click();
  // De loin, la page le dit une fois et y mène : elle se rouvre quand il arrive.
  await lire(() => { const { partie } = window.jeu.session; const e = partie.etat; const { personnes } = e.simulation; const q = personnes.find((p) => p.etal); partie.vivre({ ...e, simulation: { ...e.simulation, personnes: personnes.map((p) => (p.id === 'joueur' ? { ...p, x: q.x - 22, y: q.y, chemin: [], ordres: [], activite: { genre: 'oisif', etape: 'faire' } } : p)) } }); });
  await lire(() => window.jeu.session.ouvrirRoyaume('Commerce'));
  await page.waitForSelector('[data-cle="marchand/aller"]', { timeout: 8000 });
  verifier((await page.locator('.royaume').innerText()).split('Approche-toi').length === 2, 'trop loin, dit une seule fois');
  await photo('trop-loin');
  await taper(o, '[data-cle="marchand/aller"]');
  await page.waitForSelector('.royaume', { state: 'hidden', timeout: 5000 });
  await page.waitForSelector('.royaume:visible', { timeout: 60000 });
  verifier(!/Approche-toi/.test(await page.locator('.royaume').innerText()), 'il y va, et la page se rouvre');
  const halte = () => lire(() => { const { activite } = window.jeu.session.partie.etat.simulation.personnes.find((p) => p.id === 'joueur'); return activite.halte ? activite.reste : 0; });
  verifier((await halte()) > 2, 'il s’arrête devant l’étal tant que la page est ouverte');
  // Le bouton retour du téléphone, jusqu'à la carte : il n'y reste pas planté.
  for (let i = 0; i < 4 && (await page.locator('.royaume').isVisible()); i++) { await page.goBack(); await o.attendre(300); }
  verifier(!(await page.locator('.royaume').isVisible()) && (await halte()) <= 0.06, `fermée par le bouton retour, il reprend (${await halte()})`);
  // Rouverte aussitôt, elle le retient encore.
  await lire(() => window.jeu.session.ouvrirRoyaume('Commerce'));
  await o.attendre(1500);
  verifier((await halte()) > 2, `fermée puis rouverte, il reste (${await halte()})`);
  await page.locator('.royaume .retour').click();
  // Déjà devant l'étal, un ouvrage en tête, sans y avoir été envoyé.
  await lire(() => { const { partie } = window.jeu.session; const e = partie.etat; const { personnes } = e.simulation; const q = personnes.find((p) => p.etal); const la = q.etal.halte ? { x: q.etal.halte.x + 0.1, y: q.etal.halte.y + 1.9 } : { x: q.x, y: q.y + 1.5 }; partie.vivre({ ...e, simulation: { ...e.simulation, personnes: personnes.map((p) => (p.id === 'joueur' ? { ...p, ...la, chemin: [], ordres: [], activite: { genre: 'vaquer', etape: 'aller', lieu: { x: q.x + 25, y: q.y + 8, portee: 1 }, reste: 1 } } : p)) } }); window.jeu.session.ouvrirRoyaume('Commerce'); });
  await o.attendre(4000);
  verifier((await halte()) > 2 && !/Approche-toi/.test(await page.locator('.royaume').innerText()), 'déjà là, il s’arrête aussi et l’on peut traiter');
  await page.locator('.royaume .retour').click();
  await photo('apres');
  verifier(await o.passer(24, () => !window.jeu.session.partie.etat.simulation.personnes.some((p) => p.etal)), 'il repart le soir');
  verifier(!(await page.locator('.annonce-visiteur').isVisible()), 'l’annonce s’en va');
  await o.contexte.close();
  console.log(`On vend et on achète au marchand (${vue}).`);
}

/** L'élevage : clore, en faire un enclos, acheter des poules au marchand, ramasser les œufs, garder un pré et le faucher. */
async function elevage(vue) {
  const o = await paysNeuf(vue, 'elevage');
  const { page, t, lire, photo } = o;
  const ferme = () => lire(() => window.jeu.session.partie.etat.simulation.elevage);
  await o.garnir();
  await auNiveau(lire, 5);
  // Un coin sans arbre sur son terrain.
  const { x: dx, y: dy } = o.depart;
  const q = { x: dx + 6, y: dy + 24 };
  const milieu = { x: q.x + 5, y: q.y + 4 };
  await o.autour(milieu, 8);
  await t.main.section('ateliers');
  await t.main.modele('Clôture de piquets');
  await o.autour(milieu, 8);
  for (const [x, y] of [[0, 0], [10, 0], [10, 8], [0, 8], [0, 0]]) await t.toucher(await o.m(q.x + x, q.y + y));
  verifier((await t.etat()).traces.length === 1, 'la clôture est tracée');
  await t.main.finir();
  await lire(() => window.jeu.session.ouvrir(null));
  await o.attendre(300);
  await t.toucher(await o.m(q.x + 7, q.y + 8));
  await t.main.agir('Portail');
  verifier((await t.etat()).traces[0].portails?.length === 1, 'un portail y est posé');
  await t.bouton('Agir', '.outils');
  // Tenir le doigt sur l'herbe du clos.
  await o.autour(milieu, 8);
  await t.derouler(await o.m(milieu.x + 2, milieu.y + 1));
  verifier(/En faire un enclos/.test(await t.crans()), `l’herbe close propose un enclos (${await t.crans()})`);
  await photo('en-faire-un-enclos');
  await t.cran('En faire un enclos');
  verifier((await ferme()).enclos.length === 1, 'l’enclos est fait');
  // Le poulailler et la mangeoire, depuis Construire, Jardin.
  await t.main.section('ateliers');
  await t.main.modele('Poulailler');
  await o.autour(milieu, 8);
  await t.toucher(await o.m(q.x + 2.5, q.y + 2.3));
  await t.main.finir();
  await t.main.modele('Mangeoire');
  await o.autour(milieu, 8);
  await t.toucher(await o.m(q.x + 7, q.y + 2.2));
  await t.main.finir();
  verifier((await t.etat()).exterieurs.filter((e) => ['poulailler', 'mangeoire'].includes(e.type)).length === 2, 'le poulailler et la mangeoire sont posés');
  await lire(() => { const { partie } = window.jeu.session; const e = partie.etat; partie.vivre({ ...e, simulation: { ...e.simulation, pieces: 400, stocks: e.simulation.stocks.map((s, i) => (i ? s : { ...s, contenu: { ...s.contenu, planches: 60, clous: 20, ble: 60 } })) } }); });
  await t.bouton('Agir', '.outils');
  verifier(await o.passer(24 * 7, () => !window.jeu.session.partie.etat.simulation.chantiers.length), 'ils sont bâtis');
  // Le marchand, et ses cages.
  verifier(await o.passer(24 * 9, () => window.jeu.session.partie.etat.simulation.personnes.some((p) => p.etal?.etape === 'tenir')), 'le marchand s’installe');
  await lire(() => { const { partie } = window.jeu.session; const e = partie.etat; const { personnes } = e.simulation; const m = personnes.find((p) => p.etal); partie.vivre({ ...e, simulation: { ...e.simulation, personnes: personnes.map((p) => (p.id === 'joueur' ? { ...p, x: m.x - 14, y: m.y, chemin: [], ordres: [], activite: { genre: 'oisif', etape: 'faire' } } : p)) } }); });
  await page.waitForSelector('.annonce-visiteur:visible', { timeout: 15000 });
  await taper(o, '.annonce-visiteur');
  await page.waitForSelector('.roulette:visible', { timeout: 8000 });
  await t.cran('Vendre et acheter');
  await page.waitForSelector('.royaume:visible', { timeout: 60000 });
  await page.locator('[data-cle="sens/betes"]').click();
  await page.locator('[data-cle="volaille/poule/4"]').evaluate((x) => x.scrollIntoView({ block: 'center' })); // La page se redessine chaque seconde : d'un seul coup, sans attendre.
  await o.attendre(500);
  verifier(/Poule[\s\S]*les\s4\s:\s48[\s\S]*Par 4/.test(await page.locator('.royaume').innerText()), 'il a des cages, et le prix du lot se lit');
  await photo('cages');
  const bourse = await lire(() => window.jeu.session.partie.etat.simulation.pieces);
  await page.locator('[data-cle="volaille/poule/4"]').click();
  await o.attendre(400);
  await page.locator('[data-cle="volaille/oie/1"]').click();
  await o.attendre(400);
  const apres = await lire(() => window.jeu.session.partie.etat.simulation.pieces);
  const troupes = () => lire(() => Object.fromEntries((window.jeu.session.partie.etat.simulation.elevage.enclos[0]?.troupes ?? []).map((x) => [x.espece, x.adultes])));
  verifier(JSON.stringify(await troupes()) === '{"poule":4,"oie":1}' && Math.abs(bourse - apres - 73) < 0.01, `quatre poules et une oie, 73 pièces (${JSON.stringify(await troupes())}, ${bourse - apres})`);
  await page.locator('.royaume .retour').click();
  await o.autour(milieu, 7);
  await o.attendre(1200);
  await photo('les-poules');
  // La fiche : ce qu'elles font, et « S'en occuper chaque jour ».
  await t.derouler(await o.m(milieu.x + 3, milieu.y + 2.5));
  verifier(/4 poules/.test(await t.crans()) && /S’en occuper chaque jour/.test(await t.crans()), `la fiche de l’enclos (${await t.crans()})`);
  await photo('fiche');
  await t.cran('S’en occuper chaque jour');
  verifier((await ferme()).enclos[0].tousLesJours === true, 'il s’en occupe chaque jour');
  verifier(await o.passer(24 * 4, () => (window.jeu.session.partie.etat.simulation.bilan.recolte.oeufs ?? 0) >= 1), 'des œufs sont ramassés');
  // Le toit s'ouvre.
  if (await lire(() => window.jeu.session.partie.etat.horloge.heure < 8 || window.jeu.session.partie.etat.horloge.heure > 18)) await lire(() => window.jeu.session.partie.reglerHeure(10));
  await o.autour({ x: q.x + 3, y: q.y + 3 }, 4);
  await t.derouler(await o.m(q.x + 2.5, q.y + 2.3));
  await t.cran('Voir dedans');
  await o.attendre(700);
  verifier((await lire(() => window.jeu.session.toitsOuverts().length)) >= 1, 'le toit du poulailler s’ouvre');
  await photo('toit-ouvert');
  // Royaume, Domaine : les bêtes et leur état.
  await t.bouton('Royaume', '.outils');
  await versPage(o, 'Domaine', 'Bêtes');
  await o.attendre(400);
  // Le compte de cette basse-cour, petits compris : le jeu a avancé, des poussins ont pu naître.
  const combien = (await ferme()).enclos[0].troupes.reduce((n, x) => n + x.adultes + (x.petits ?? []).reduce((k, y) => k + y.nombre, 0), 0);
  verifier(new RegExp(`Enclos : ${combien} bêtes[\\s\\S]*4 poules`).test(await page.locator('.royaume').innerText()), `Domaine montre les poules (${(await page.locator('.royaume').innerText()).slice(0, 300)})`);
  await photo('biens');
  await page.locator('.royaume .retour').click();
  // Le pré : peindre, attendre que l'herbe monte, faucher, sécher, mettre en bottes.
  await t.main.section('terrain');
  await lire(() => window.jeu.session.prendreTerre('pre'));
  const p = { x: q.x + 13, y: q.y + 1 };
  await o.autour({ x: p.x + 4, y: p.y + 3 }, 8);
  for (const y of [1, 3, 5]) await o.peindre({ x: p.x + 1, y: p.y + y }, { x: p.x + 7, y: p.y + y });
  await photo('peindre-le-pre');
  await t.main.finir();
  verifier((await ferme()).pres.length === 1, 'le pré est gardé en foin');
  await lire(() => { const { partie } = window.jeu.session; const e = partie.etat; const el = e.simulation.elevage; partie.vivre({ ...e, simulation: { ...e.simulation, elevage: { ...el, pres: el.pres.map((x) => ({ ...x, herbe: 1 })) } } }); });
  await t.bouton('Agir', '.outils');
  await o.autour({ x: p.x + 4, y: p.y + 3 }, 6);
  await t.derouler(await o.m(p.x + 3, p.y + 3));
  verifier(/Pré à foin.*Faucher ce pré/.test(await t.crans()), `la fiche du pré (${await t.crans()})`);
  await photo('pre-haut');
  await t.cran('Faucher ce pré');
  verifier(await o.passer(24 * 4, () => window.jeu.session.partie.etat.simulation.elevage.pres[0].phase === 'seche'), 'le pré est fauché');
  await o.attendre(900);
  await photo('foin-qui-seche');
  verifier(await o.passer(24 * 8, () => (window.jeu.session.partie.etat.simulation.bilan.recolte.fourrage ?? 0) > 1), 'le foin est mis en bottes');
  await photo('foin-rentre');
  const garde = await lire(() => JSON.stringify(window.jeu.session.partie.etat.simulation.elevage.enclos[0].troupes.map((x) => [x.espece, x.adultes])));
  await o.recharger();
  verifier((await lire(() => JSON.stringify(window.jeu.session.partie.etat.simulation.elevage.enclos[0].troupes.map((x) => [x.espece, x.adultes])))) === garde, 'les bêtes reviennent après rechargement');
  await o.contexte.close();
  console.log(`Un enclos, des poules, des œufs et du foin (${vue}).`);
}

/** Les parties préparées pour les troupeaux, avec la même ferme que les essais des règles (`src/jeu/banc/ferme.ts`). */
let fermes = null;
async function preparerFermes() {
  if (fermes) return fermes;
  const v = await createServer({ logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
  const [M, c, S, F] = await Promise.all(['/src/modele/index.ts', '/src/carte/index.ts', '/src/simulation/index.ts', '/src/jeu/banc/ferme.ts'].map((x) => v.ssrLoadModule(x)));
  M.brancherCarte(c.generateur, c.climatPour);
  const texte = (nom, e) => JSON.stringify({ nom, partie: M.serialiser(e) });
  const f = F.ferme({ l: 24, h: 24, etable: 12 });
  const niveau = (e, n) => ({ ...e, simulation: { ...e.simulation, ...(e.simulation.richesse && { richesse: { ...e.simulation.richesse, niveau: n, rang: Math.ceil(n / 5) } }) } });
  // Le marchand tient son étal, le joueur est devant lui, et l'enclos attend.
  let achat = F.nourrir(f, F.remplir(f.e, 'meule_foin', 'fourrage', 36));
  while (!achat.simulation.personnes.some((p) => p.etal?.etape === 'tenir')) achat = S.avancer(achat, 1);
  const m = achat.simulation.personnes.find((p) => p.etal);
  achat = niveau(F.avecSim(achat, { pieces: 900, personnes: achat.simulation.personnes.map((p) => (p.id === 'joueur' ? { ...p, x: m.x + 1.2, y: m.y + 1.2, chemin: [], ordres: [] } : p)) }), 8);
  // La belle saison : tout le troupeau, un tas de fumier, et un champ à côté.
  const t = F.troupe;
  const troupes = [t('vache', 4, { petits: [{ nombre: 2, depuis: 7 * 1440 }] }), t('mouton', 9, { petits: [{ nombre: 4, depuis: 7 * 1440 }] }), t('chevre', 2, { petits: [{ nombre: 1, depuis: 7 * 1440 }] }), t('cochon', 2, { petits: [{ nombre: 3, depuis: 7 * 1440 }] })];
  let ete = F.regler(F.nourrir(f, F.remplir(f.e, 'meule_foin', 'fourrage', 36)), { troupes, attente: { lait: 4.6 }, fumier: 12, nom: 'Le grand pré' });
  ete = niveau(F.auJour(ete, 9, 9), 8);
  const cases = Array.from({ length: 40 }, (_, i) => ({ x: f.o.x + (i % 8), y: f.o.y + f.h + 4 + Math.floor(i / 8) }));
  ete = S.creerChamp(ete, cases, 'legumes').etat;
  ete = F.avecSim(ete, { personnes: ete.simulation.personnes.map((p) => (p.id === 'joueur' ? { ...p, x: f.milieu.x + 2, y: f.milieu.y + 2, chemin: [], ordres: [] } : p)) });
  // La veille d'un marché : trop de moutons et de cochons, et quelqu'un qui s'en occupe.
  const veille = niveau(F.auJour(F.engager(F.regler(F.nourrir(f, F.remplir(f.e, 'meule_foin', 'fourrage', 36)), { troupes: [t('vache', 2, { nees: 1 }), t('mouton', 8, { males: 4, mue: 1, nees: 1 }), t('cochon', 5, { males: 2, nees: 1 })], gardes: { mouton: 5, cochon: 4 }, soigne: 8 * 1440 + 480, nom: 'Le grand pré' }), 'eleveur', { x: f.milieu.x, y: f.milieu.y }), 8, 13), 8);
  // L'hiver, sans une botte : des bêtes malades, et un éleveur.
  const hiver = niveau(F.auJour(F.engager(F.regler(F.nourrir(f, F.sansFourrage(f.e)), { troupes: [t('vache', 4, { malade: 10, etat: 0.2, faim: 1 }), t('mouton', 9, { mue: 1, tondu: 9 * 1440, etat: 0.5, faim: 0.9 })], pature: 0, fumier: 30, nom: 'Le grand pré' }), 'eleveur', { x: f.milieu.x, y: f.milieu.y }), 42, 11.5), 8);
  // Les ateliers : une fin d'été, de la place, un puits, des ruches pleines, et de quoi bâtir et faire marcher les quatre. Personne du métier encore.
  let ouvrage = S.avancer(F.regler(F.remplir(f.e, 'meule_foin', 'fourrage', 36), { troupes: [t('vache', 1), t('mouton', 3, { mue: 1, tondu: 9 * 1440 })], pature: 80, nom: 'Le grand pré' }), 1);
  const cote = { x: f.o.x + f.l + 7, y: f.o.y + 1 };
  const place = M.casesDuPinceau(ouvrage, [{ x: cote.x + 2, y: cote.y + 14 }, { x: cote.x + 2, y: cote.y + 22 }], 14).filter((c) => !M.estAMoi(ouvrage, c.x, c.y));
  if (place.length) { const r = M.agrandirTerrain(ouvrage, place); if (r.ok) ouvrage = r.etat; }
  for (const [type, x, y] of [['puits', 8, 22], ['rucher_planches', 6, 9.5], ['marguerites', 6, 12]]) { const r = M.poserExterieur(ouvrage, { type, point: { x: cote.x + x, y: cote.y + y }, angle: 0 }); if (!r.ok) throw new Error(`${type} : ${r.raison}`); ouvrage = r.etat; }
  ouvrage = F.batiTout(ouvrage);
  ouvrage = S.avancer(ouvrage, 1);
  ouvrage = niveau(F.auJour(ouvrage, 23, 7), 8);
  for (const [i, [r, q]] of [['planches', 60], ['clous', 12], ['fer', 8], ['osier', 6], ['peaux', 14], ['laine', 40], ['lait', 14], ['suif', 12], ['cire', 4]].entries()) ouvrage = F.donner(ouvrage, r, q, { x: cote.x - 1 + (i % 5) * 2, y: cote.y + 7.4 + Math.floor(i / 5) * 1.4 });
  ouvrage = F.donner(F.donner(ouvrage, 'pain', 300, { x: cote.x + 9, y: cote.y + 2 }), 'bois', 120, { x: cote.x + 9, y: cote.y + 5 });
  ouvrage = F.avecSim(ouvrage, { personnes: ouvrage.simulation.personnes.map((p) => (p.id === 'joueur' ? { ...p, x: cote.x + 2.5, y: cote.y + 6.4, chemin: [], ordres: [] } : p)) });
  let dressee = M.poserExterieur(ouvrage, { type: 'cuve_tanneur', point: { x: cote.x + 1, y: cote.y + 21 }, angle: 0 }).etat;
  for (const [type, x, y, angle] of [['rouet', 1.4, 3.2, 0], ['moule_chandelles', 4, 3, 0], ['egouttoir', 4, 4.55, Math.PI]]) { const r = M.poserMeuble(dressee, { type, point: { x: cote.x + x, y: cote.y + y }, angle }); if (!r.ok) throw new Error(`${type} : ${r.raison}`); dressee = r.etat; }
  dressee = F.batiTout(dressee);
  const seuls = ['tanneur', 'fileuse', 'eleveur', 'cirier', 'apiculteur'].reduce((e, m, i) => F.engager(e, m, { x: cote.x + i, y: cote.y + 7 }), dressee);
  await v.close();
  return (fermes = { f, cote, ouvrage: texte('La ferme', ouvrage), seuls: texte('La ferme', seuls), achat: texte('La ferme', achat), ete: texte('La ferme', ete), veille: texte('La ferme', veille), hiver: texte('La ferme', hiver) });
}
/** Les pays préparés pour la chasse (`src/jeu/banc/chasse.ts`) : peu de parties ont déjà un titre. */
let chasses = null;
async function preparerChasses() {
  if (chasses) return chasses;
  const v = await createServer({ logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
  const [M, c, S, F, C] = await Promise.all(['/src/modele/index.ts', '/src/carte/index.ts', '/src/simulation/index.ts', '/src/jeu/banc/ferme.ts', '/src/jeu/banc/chasse.ts'].map((x) => v.ssrLoadModule(x)));
  M.brancherCarte(c.generateur, c.climatPour);
  const texte = (e) => JSON.stringify({ nom: 'La chasse', partie: M.serialiser(e) });
  const pres = (e, g, d = 45) => { const x = C.legroupe(e, g); const j = S.ordonner(e, 'joueur', { genre: 'aller', vers: { x: x.x + d, y: x.y } }); return { x, e: C.poserLeJoueur(e, j.ok ? { x: x.x + d, y: x.y } : { x: x.x - d, y: x.y }) }; };
  // Un paysan du niveau 11, en été : la petite chasse.
  const p = C.paysDeChasse({ jour: 20, heure: 6 });
  const petit = C.annoblir(C.equiper(F.donner(p.e, 'peaux', 2, p.logis), 'fronde', 'filet', 'arc'), 3, 11);
  const perdrix = pres(petit, 'perdrix');
  // Un écuyer, en automne, avec deux compagnons : la grande.
  const q = C.paysDeChasse({ jour: 30, heure: 7, gens: 2, noble: true });
  const noble = C.equiper(q.e, 'epieu', 'cor', 'arc_long');
  const sanglier = pres(noble, 'sanglier', 45);
  const compagnons = { ...sanglier.e, simulation: { ...sanglier.e.simulation, personnes: sanglier.e.simulation.personnes.map((x, i) => (x.id === 'joueur' ? x : { ...x, x: sanglier.e.simulation.personnes[0].x, y: sanglier.x.y + 2 * i, chemin: [] })) } };
  // Des bêtes à voir de près, chacune à sa place, et un affût sous la neige.
  const ou = {};
  for (const g of ['lapin', 'lievre', 'faisan', 'chevreuil', 'renard', 'biche', 'cerf', 'sanglier', 'loup']) ou[g] = C.legroupe(noble, g, 900);
  const la = C.legroupe(petit, 'chevreuil');
  const neige = C.avecChasse(F.auJour(petit, 41, 8), { affuts: [{ id: 'affut-1', x: la.x - 14, y: la.y, depuis: 40 * 1440 }] });
  const trophees = F.avecSim(noble, { ranges: ['bois_cerf', 'hure_sanglier', 'peau_loup', 'peau_ours'].map((type, i) => ({ id: `trophee-${i}`, type, modele: 0, graine: i, finition: 'brut', qualite: 1, offert: true, maisonId: noble.maisons[0].id })) });
  await v.close();
  return (chasses = { petit: texte(perdrix.e), perdrix: perdrix.x, noble: texte(compagnons), sanglier: sanglier.x, betes: texte(trophees), ou, neige: texte(C.poserLeJoueur(neige, { x: la.x - 30, y: la.y })), chevreuil: la, logis: q.logis });
}
/** La chasse : toucher une bête, choisir son arme, guetter, tirer ; les bêtes qui fuient ; la page Chasse ; puis l'écuyer et le sanglier. */
async function chasse(vue) {
  const c = await preparerChasses();
  const etat = (lire) => lire(() => window.jeu.session.partie.etat.simulation.chasse ?? null);
  const vitesse = (lire, n) => lire((k) => window.jeu.session.partie.reglerVitesse(k), n);
  /** Le doigt tenu sur une bête de ce groupe, là où l'écran la montre. */
  const toucher = async (o, id) => {
    const ou = await o.lire((x) => window.jeu.moteur.monde.animaux.gibierVu(x), id);
    verifier(ou.length, `les bêtes de ${id} se voient`);
    const p = await o.m(ou[0].x, ou[0].y);
    // À quelques points près : personne ne vise juste.
    await o.t.derouler({ x: p.x + 9, y: p.y - 8 });
  };
  /** La carte va à l'une d'elles : un groupe se promène dans tout son domaine. */
  const cadrer = async (o, id, d) => {
    const q = await o.lire((x) => { const { jeu } = window; const [p] = jeu.moteur.gibierVu(jeu.session.partie.etat, x); return p && { x: p.x, y: p.y }; }, id);
    if (q) await o.autour(q, d);
    return q;
  };
  let o = await paysNeuf(vue, 'chasse-a', undefined, c.petit);
  let { page, t, lire, photo } = o;
  await t.bouton('Agir', '.outils');
  await vitesse(lire, 0);
  await cadrer(o, c.perdrix.id, 6);
  await o.attendre(2500);
  await photo('perdrix');
  await toucher(o, c.perdrix.id);
  verifier(/perdrix/i.test(await page.locator('.roulette').innerText()) && /À la fronde.*Au filet.*À l’arc.*Observer/.test((await t.crans()).replace(/\s+/g, ' ')), `le menu des perdrix (${await t.crans()})`);
  await photo('menu-perdrix');
  await t.cran('Au filet');
  await vitesse(lire, 1);
  verifier((await etat(lire)).sorties.length === 1, 'la partie est commencée');
  verifier(await o.passer(8, () => (window.jeu.session.partie.etat.simulation.chasse.sorties[0]?.fait ?? 9) > 0.5), 'il guette');
  await vitesse(lire, 0);
  await o.autour(await lire(() => { const q = window.jeu.session.partie.etat.simulation.chasse.sorties[0]; return { x: q.x, y: q.y }; }), 5);
  await o.attendre(2500);
  await photo('au-filet');
  await vitesse(lire, 1);
  verifier(await o.passer(12, () => window.jeu.session.partie.etat.simulation.chasse.essais === 1), 'la partie finit');
  await vitesse(lire, 0);
  await o.attendre(900);
  const finie = await etat(lire);
  verifier(finie.nouvelle.quoi === 'prise' || finie.nouvelle.quoi === 'bredouille', 'une prise, ou bredouille');
  await photo('apres-la-partie');
  // Le coup de filet les a déjà fait fuir : on attend qu'elles soient revenues et calmes. Sans cela, c'est cette peur-là que l'on verrait, ou rien si elle vient de passer.
  await vitesse(lire, 1);
  const peur = () => lire((id) => !!window.jeu.moteur.monde.animaux.fuites.groupes.get(id)?.peur, c.perdrix.id);
  for (let k = 0; k < 120 && await peur(); k++) await o.attendre(500);
  verifier(!(await peur()), 'après le filet, elles reviennent');
  // Puis quelqu'un vient tout près, et y reste : elles s'en vont. D'assez près pour qu'on les voie sur la photo.
  await cadrer(o, c.perdrix.id, 6);
  await lire((id) => { const { moteur: m, session: { partie } } = window.jeu; const e = partie.etat; const [q] = m.gibierVu(e, id); partie.vivre({ ...e, simulation: { ...e.simulation, personnes: e.simulation.personnes.map((p) => (p.id === 'joueur' ? { ...p, x: q.x + 6, y: q.y, chemin: [], ordres: [], autonome: false, activite: { genre: 'oisif', etape: 'faire', reste: 1 } } : p)) } }); }, c.perdrix.id);
  for (let k = 0; k < 40 && !(await peur()); k++) await o.attendre(250);
  verifier(await peur(), 'elles fuient quand on arrive');
  await photo('elles-s-envolent');
  // La page Chasse.
  await vitesse(lire, 0);
  await t.bouton('Royaume', '.outils');
  await versPage(o, 'Domaine', 'Chasse');
  await o.attendre(900);
  const dit = (await page.locator('.royaume').innerText()).replace(/\s+/g, ' ');
  verifier(/Fronde Filet Arc Pointes Arc long Épieu Cor Gibier/.test(dit) && /Gros gibier dès Écuyer, niveau 21/.test(dit) && /Ce qui aide/.test(dit), `la page Chasse : les armes, le gibier, ce qui aide (${dit})`);
  await toucherCle(o, 'arme/arc');
  verifier((await page.locator('.royaume .detail-std').count()) === 1, 'toucher une arme ouvre sa ligne');
  await toucherCle(o, 'rangee/gros-gibier');
  const petits = await lire(() => [...document.querySelectorAll('.royaume .contenu button')].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 43.5).map((b) => `${b.textContent} ${b.getBoundingClientRect().height}`));
  verifier(!petits.length, `des boutons assez hauts (${petits.join(', ')})`);
  await photo('page');
  await page.locator('.royaume .cases-std').last().evaluate((x) => x.scrollIntoView({ block: 'center' }));
  await photo('page-suite');
  if (vue === 'portrait') { await page.setViewportSize({ width: 360, height: 740 }); await o.attendre(600); verifier(await lire(() => document.querySelector('.royaume .contenu').scrollWidth <= document.querySelector('.royaume .contenu').clientWidth + 1), 'rien ne dépasse à 360'); await photo('page-360'); await page.setViewportSize(VUES.portrait); await o.attendre(300); }
  // « Voir » mène à la bête, menu ouvert.
  const voir = page.locator('.royaume button[data-cle^="gibier/"][aria-label$="Voir sur la carte"]').first();
  await voir.evaluate((x) => x.scrollIntoView({ block: 'center' }));
  await voir.click();
  await page.waitForSelector('.roulette:visible', { timeout: 5000 });
  verifier(!(await page.locator('.royaume').isVisible()), 'la page se referme sur la carte');
  await photo('voir');
  await lire(() => window.jeu.session.roulette.fermer());
  const garde = JSON.stringify(await etat(lire));
  await o.recharger();
  verifier(JSON.stringify(await etat(lire)) === garde, 'la chasse revient après rechargement');
  await o.contexte.close();
  // L'écuyer et ses deux compagnons.
  o = await paysNeuf(vue, 'chasse-b', undefined, c.noble);
  ({ page, t, lire, photo } = o);
  await t.bouton('Agir', '.outils');
  await vitesse(lire, 0);
  await cadrer(o, c.sanglier.id, 9);
  await o.attendre(2500);
  await toucher(o, c.sanglier.id);
  verifier(/À l’épieu, seul.*À l’épieu, à deux.*À l’épieu, à trois/.test((await t.crans()).replace(/\s+/g, ' ')) && /blessure/i.test(await page.locator('.roulette').innerText()), `le menu dit le risque (${await t.crans()})`);
  await photo('menu-sanglier');
  await t.cran('À l’épieu, à trois');
  await vitesse(lire, 1);
  verifier((await etat(lire)).sorties[0]?.avec?.length === 2, 'ils y vont à trois');
  verifier(await o.passer(20, () => (window.jeu.session.partie.etat.simulation.chasse.sorties[0]?.fait ?? 9) > 1.2), 'ils guettent');
  await vitesse(lire, 0);
  await o.autour(await lire(() => { const q = window.jeu.session.partie.etat.simulation.chasse.sorties[0]; return { x: q.x, y: q.y }; }), 7);
  await o.attendre(2500);
  await photo('a-l-epieu');
  await vitesse(lire, 1);
  verifier(await o.passer(20, () => window.jeu.session.partie.etat.simulation.chasse.essais === 1), 'la battue finit');
  verifier((await lire(() => window.jeu.session.partie.etat.simulation.personnes.every((p) => p.sante > 0.8))), 'personne n’est en danger');
  await vitesse(lire, 0);
  await o.attendre(900);
  await photo('apres-la-battue');
  await o.contexte.close();
  // Les bêtes une à une, telles qu'un téléphone les montre ; les trophées au logis ; l'affût sous la neige.
  o = await paysNeuf(vue, 'chasse-c', undefined, c.betes);
  ({ page, t, lire, photo } = o);
  await vitesse(lire, 0);
  await t.bouton('Agir', '.outils');
  for (const [g, x] of Object.entries(c.ou)) {
    if (!x) continue;
    await cadrer(o, x.id, vue === 'portrait' ? 5 : 4);
    await o.attendre(2200);
    const n = await lire((id) => window.jeu.moteur.monde.animaux.gibierVu(id).length, x.id);
    if (!n) await o.attendre(4000);
    verifier((await lire((id) => window.jeu.moteur.monde.animaux.gibierVu(id).length, x.id)) > 0, `${g} se voit`);
    await photo(`bete-${g}`);
  }
  await o.contexte.close();
  o = await paysNeuf(vue, 'chasse-d', undefined, c.neige);
  ({ page, t, lire, photo } = o);
  await vitesse(lire, 0);
  await t.bouton('Agir', '.outils');
  await o.autour({ x: c.chevreuil.x - 7, y: c.chevreuil.y }, 9);
  await o.attendre(2500);
  await photo('affut-neige');
  await o.contexte.close();
  console.log(`La chasse : une bête touchée, un guet, une fuite, la page, et la battue au sanglier (${vue}).`);
}
/** Les troupeaux : les acheter, les voir de loin et de près, traire, tondre, l'étable toit ouvert, le fumier, Biens, et l'hiver. */
async function troupeaux(vue) {
  const { f, achat, ete, veille, hiver } = await preparerFermes();
  const { o: coin, milieu } = f;
  const etable = { x: coin.x + 7, y: coin.y - 3 };
  const clos = (lire) => lire(() => window.jeu.session.partie.etat.simulation.elevage.enclos[0]);
  // Chez le marchand.
  let o = await paysNeuf(vue, 'troupeaux-a', undefined, achat);
  let { page, t, lire, photo } = o;
  await lire(() => window.jeu.session.ouvrirRoyaume('Commerce'));
  await page.waitForSelector('.royaume:visible', { timeout: 60000 });
  await page.locator('[data-cle="sens/betes"]').click();
  await page.locator('[data-cle="volaille/vache/1"]').evaluate((x) => x.scrollIntoView({ block: 'center' })); // La page se redessine chaque seconde : d'un seul coup, sans attendre.
  await o.attendre(500);
  verifier(/Vache/.test(await page.locator('.royaume').innerText()), 'il mène du bétail');
  await photo('betail-du-marchand');
  const bourse = await lire(() => window.jeu.session.partie.etat.simulation.pieces);
  for (const cle of ['volaille/vache/1', 'volaille/mouton/2', 'volaille/mouton/2', 'volaille/chevre/1', 'volaille/cochon-petit/2']) { await page.locator(`[data-cle="${cle}"]`).click(); await o.attendre(350); if (cle === 'volaille/vache/1') { verifier((await lire(() => window.jeu.session.partie.etat.simulation.pieces)) === bourse && /Acheter une vache \?\s*Pour 240 pièces/.test(await page.locator('.royaume').innerText()), 'cent pièces ou plus : on demande d’abord'); await page.locator(`[data-cle="oui/${cle}"]`).click(); await o.attendre(350); } }
  const la = (await clos(lire)).troupes.map((x) => `${x.adultes + (x.petits ?? []).reduce((n, p) => n + p.nombre, 0)} ${x.espece}`).join(', ');
  verifier(la === '1 vache, 4 mouton, 1 chevre, 2 cochon', `une vache, quatre moutons, une chèvre et deux porcelets (${la})`);
  const paye = bourse - (await lire(() => window.jeu.session.partie.etat.simulation.pieces));
  verifier(Math.abs(paye - 480) < 0.01, `480 pièces (${paye})`);
  await page.locator('.royaume .retour').click();
  await o.contexte.close();
  // La belle saison.
  o = await paysNeuf(vue, 'troupeaux-b', undefined, ete);
  ({ page, t, lire, photo } = o);
  await t.bouton('Agir', '.outils');
  await o.autour(milieu, vue === 'paysage' ? 13 : 18);
  await o.attendre(2500);
  await photo('de-loin');
  verifier((await lire(() => [...window.jeu.moteur.monde.animaux.individus.keys()].filter((k) => k.startsWith('troupeau/')).length)) === 27, 'les vingt-sept bêtes se voient');
  await o.autour(milieu, 4.5);
  await o.attendre(2500);
  await photo('de-pres');
  const surLHerbe = async () => { await o.autour(milieu, 7); await t.derouler(await o.m(milieu.x + 5, milieu.y + 5)); };
  await lire(() => window.jeu.session.partie.reglerVitesse(0));
  await surLHerbe();
  verifier(/Traire [45](,\d)? seaux de lait/.test(await t.crans()) && /Tondre 9 moutons/.test(await t.crans()), `la fiche de l’enclos (${await t.crans()})`);
  await photo('fiche-enclos');
  await t.cran('Traire');
  await lire(() => window.jeu.session.partie.reglerVitesse(1));
  verifier(await o.passer(6, () => (window.jeu.session.partie.etat.simulation.elevage.enclos[0].fait ?? 0) > 1.6), 'il trait');
  await lire(() => window.jeu.session.partie.reglerVitesse(0));
  await o.autour(milieu, 3);
  await o.attendre(12000);
  await photo('la-traite');
  await lire(() => window.jeu.session.partie.reglerVitesse(1));
  verifier(await o.passer(40, () => (window.jeu.session.partie.etat.simulation.bilan.recolte.lait ?? 0) > 3), 'le lait est tiré');
  if (await lire(() => window.jeu.session.partie.etat.horloge.heure < 7 || window.jeu.session.partie.etat.horloge.heure > 14)) await lire(() => window.jeu.session.partie.reglerHeure(9));
  await lire(() => window.jeu.session.partie.reglerVitesse(0));
  await surLHerbe();
  await t.cran('Tondre');
  await lire(() => window.jeu.session.partie.reglerVitesse(1));
  verifier(await o.passer(60, () => (window.jeu.session.partie.etat.simulation.elevage.enclos[0].tonte ?? 0) > 2.2), 'il tond');
  await lire(() => window.jeu.session.partie.reglerVitesse(0));
  await o.autour(milieu, 4);
  await o.attendre(16000);
  await photo('la-tonte');
  await sourdEnConstruire(o, 'un enclos de moutons', milieu);
  await t.bouton('Agir', '.outils');
  await o.autour(milieu, 4);
  verifier((await lire(() => window.jeu.session.partie.etat.simulation.bilan.recolte.laine ?? 0)) >= 6, 'la laine est à terre');
  // La nuit, elles rentrent ; le toit s'ouvre.
  await lire(() => window.jeu.session.partie.reglerHeure(22.5));
  await o.autour(etable, vue === 'portrait' ? 6.5 : 4);
  await o.attendre(25000);
  await photo('etable-la-nuit');
  await lire(() => window.jeu.session.partie.reglerHeure(7));
  await lire(() => window.jeu.session.partie.reglerHeure(5));
  await o.attendre(600);
  await t.derouler(await o.m(etable.x + 1, etable.y + 0.5));
  verifier(/Voir l’enclos/.test(await t.crans()), `la fiche de l’étable (${await t.crans()})`);
  await photo('fiche-etable');
  const id = await lire(() => window.jeu.session.partie.etat.maisons[0].id);
  await lire((x) => { const { session: s } = window.jeu; s.ouvrir(null); if (!s.toits.has(x)) s.basculerToitDe(x); }, id);
  await o.attendre(1500);
  await photo('etable-ouverte-aube');
  // Au petit jour, avant qu'elles ne sortent.
  await lire(() => window.jeu.session.partie.reglerHeure(6));
  await o.autour({ x: coin.x + 4, y: etable.y }, 3);
  await o.attendre(1200);
  await photo('etable-ouverte-de-pres');
  await lire(() => window.jeu.session.partie.reglerHeure(12));
  // Royaume, Domaine.
  await t.bouton('Royaume', '.outils');
  await versPage(o, 'Domaine', 'Bêtes');
  await o.attendre(400);
  verifier(/4 vaches et 2 veaux/.test(await page.locator('.royaume').innerText()) && /Foin pour l’hiver/.test(await page.locator('.royaume').innerText()), 'Domaine montre les troupeaux');
  await photo('biens');
  await page.locator('.royaume .retour').click();
  // Le fumier.
  await o.autour({ x: coin.x + 4, y: coin.y + f.h + 6 }, 6);
  await t.derouler(await o.m(coin.x + 4, coin.y + f.h + 6.5));
  verifier(/Fumer ce champ/.test(await t.crans()), `le champ propose du fumier (${await t.crans()})`);
  await photo('fumer-un-champ');
  await t.cran('Fumer ce champ');
  verifier(await lire(() => window.jeu.session.partie.etat.simulation.parcelles.at(-1).fumer === true), 'le champ sera fumé');
  const garde = JSON.stringify((await clos(lire)).troupes);
  await o.recharger();
  verifier(JSON.stringify((await clos(lire)).troupes) === garde, 'le troupeau revient après rechargement');
  await o.contexte.close();
  // Combien en garder, sorte par sorte ; et ce qui part, annoncé la veille.
  o = await paysNeuf(vue, 'troupeaux-d', undefined, veille);
  ({ page, t, lire, photo } = o);
  await t.bouton('Agir', '.outils');
  verifier(await o.passer(2, () => !!window.jeu.session.partie.etat.simulation.elevage.enclos[0].depart), 'un départ est annoncé');
  await lire(() => window.jeu.session.partie.reglerVitesse(0));
  for (let i = 0; i < 6 && !/Demain/.test(await page.locator('.offre-vie').innerText()); i++) { const s = page.locator('.autres-annonces:visible'); if (await s.count()) await s.click(); await o.attendre(900); }
  await ouvrirMessage(o);
  verifier(/Demain, 3 jeunes béliers et 1 jeune cochon mâle en trop partent avec le marchand, pour 82 pièces/.test((await page.locator('.offre-vie').innerText()).replace(/\s/g, ' ')), `l’annonce de la veille (${await page.locator('.offre-vie').innerText()})`);
  await photo('depart-annonce');
  await o.autour(milieu, 7);
  await t.derouler(await o.m(milieu.x + 5, milieu.y + 5));
  verifier(/Garder celles qui partent/.test(await t.crans()) && /Moutons à garder/.test(await t.crans()) && /Vaches à garder/.test(await t.crans()), `une ligne par sorte (${await t.crans()})`);
  await photo('depart-fiche');
  await t.entrer('Moutons à garder');
  verifier(/En garder 5.*En garder 6.*En garder 4/.test((await t.crans()).replace(/\s/g, ' ')), `le réglage des moutons (${await t.crans()})`);
  await photo('garder-moutons');
  await t.cran('En garder 6');
  await o.attendre(400);
  verifier((await clos(lire)).gardes.mouton === 6 && !(await clos(lire)).depart, 'six moutons à garder, et l’annonce est à refaire');
  await lire(() => window.jeu.session.ouvrir(null));
  verifier(await o.passer(2, () => window.jeu.session.partie.etat.simulation.elevage.enclos[0].depart?.betes.mouton === 2), 'elle se redit avec le nouveau nombre');
  await lire(() => window.jeu.session.partie.reglerVitesse(0));
  for (let i = 0; i < 6 && !/Garder/.test(await page.locator('.offre-vie:visible').textContent({ timeout: 500 }).catch(() => '')); i++) { const s = page.locator('.autres-annonces:visible'); if (await s.count()) await s.click(); await o.attendre(900); }
  await ouvrirMessage(o);
  await page.locator('.offre-vie button', { hasText: 'Garder' }).click();
  await o.attendre(300);
  const ici = await clos(lire);
  verifier(!ici.depart && ici.gardes.mouton === 8 && ici.gardes.cochon === 5, `« Garder » les garde tous (${JSON.stringify(ici.gardes)})`);
  await o.contexte.close();
  // L'hiver, sans foin.
  o = await paysNeuf(vue, 'troupeaux-c', undefined, hiver);
  ({ page, t, lire, photo } = o);
  await lire(() => window.jeu.session.partie.reglerVitesse(0));
  await o.autour(milieu, 11);
  await o.attendre(4000);
  await photo('hiver');
  await t.bouton('Agir', '.outils');
  await o.autour(milieu, 7);
  await t.derouler(await o.m(milieu.x + 5, milieu.y + 5));
  verifier(/Malades/.test(await t.crans()) || /malades/.test(await page.locator('body').innerText()), 'on dit qu’elles sont malades');
  await photo('hiver-fiche');
  await lire(() => window.jeu.session.ouvrir(null));
  await lire(() => window.jeu.session.partie.reglerHeure(9));
  const h = await lire(() => window.jeu.session.partie.etat.maisons[0].id);
  await lire((x) => { const { session: s } = window.jeu; if (!s.toits.has(x)) s.basculerToitDe(x); }, h);
  await o.autour(etable, 5.5);
  await o.attendre(25000);
  await photo('hiver-etable-ouverte');
  await o.contexte.close();
  console.log(`Les troupeaux : achetés, traits, tondus, logés, et l’hiver (${vue}).`);
}

/** Un toucher sur l'atelier : sa fenêtre. */
async function ouvrirAtelier(o, p) {
  await o.t.toucher(await o.m(p.x, p.y));
  await o.page.locator('.atelier').waitFor({ timeout: 5000 }).catch(() => {});
  verifier(await o.page.locator('.atelier').isVisible(), `la fenêtre de l’atelier s’ouvre (${await o.lire(() => window.jeu.session.message?.texte)})`);
}
/** La même, au doigt tenu ou au clic droit. */
async function tenirAtelier(o, { x, y }) {
  await o.t.tenir(await o.m(x, y));
  await o.page.locator('.atelier').waitFor({ timeout: 5000 }).catch(() => {});
  verifier(await o.page.locator('.atelier').isVisible(), 'doigt tenu, la fenêtre de l’atelier s’ouvre');
}
/** Un bouton de cette fenêtre, par sa clé : amené sous les yeux, puis touché pour de bon. */
async function toucherAtelier(o, cle) {
  const b = o.page.locator(`.atelier [data-cle="${cle}"]`);
  // Au milieu : l'en-tête reste posé sur le haut de la liste.
  await b.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await o.attendre(150);
  const c = await b.boundingBox();
  verifier(c && c.width >= 43.5 && c.height >= 43.5, `« ${cle} » se touche facilement (${JSON.stringify(c)})`);
  await o.t.toucher({ x: c.x + c.width / 2, y: c.y + c.height / 2 });
}
/** Commander cette chose, d'où que soit son bouton ; « Oui » s'il le demande. */
async function commanderAtelier(o, nom) {
  const cle = await o.lire((x) => [...document.querySelectorAll('.atelier [data-cle^="commander"]')].find((b) => b.getAttribute('aria-label').endsWith(`: ${x}`))?.dataset.cle, nom);
  verifier(cle, `« Commander : ${nom} »`);
  await toucherAtelier(o, cle);
  if (await o.page.locator(`.atelier [data-cle="oui/${cle}"]`).count()) await toucherAtelier(o, `oui/${cle}`);
}
/** La fenêtre d'un atelier : la même au toucher et au doigt tenu ; sans artisan, avec lui, un ouvrage en cours ; commander, « Oui », garder ; de jour et de nuit, jusqu'au plus petit écran. */
async function atelier(vue) {
  const v = await createServer({ logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
  const [M, c, A] = await Promise.all(['/src/modele/index.ts', '/src/carte/index.ts', '/src/jeu/banc/ateliers.ts'].map((x) => v.ssrLoadModule(x)));
  M.brancherCarte(c.generateur, c.climatPour);
  // Le temps arrêté dès l'ouverture : sinon, sur une machine lente, l'artisan a déjà commencé tout seul.
  const texte = (e) => JSON.stringify({ nom: 'Les ateliers', partie: M.serialiser({ ...e, horloge: { ...e.horloge, vitesse: 0 } }) });
  const [sans, avec] = [A.paysDAteliers({ babillard: true }), A.paysDAteliers({ metiers: ['boulanger', 'fondeur', 'forgeron', 'tisserand', 'tanneur'] })];
  await v.close();
  const debordent = (o, quoi) => o.lire(() => { const f = document.querySelector('.atelier'); const l = [...f.querySelectorAll('button')].filter((b) => { const r = b.getBoundingClientRect(); return b.offsetParent && (r.width < 43.5 || r.height < 43.5 || r.left < 0 || r.right > innerWidth + 0.5); }).map((b) => b.textContent); return [...l, ...[...f.querySelectorAll('p, b, span, small, button')].filter((e) => e.clientWidth && getComputedStyle(e).display !== 'inline' && e.scrollWidth > e.clientWidth + 1).map((e) => `« ${e.textContent} » déborde`)]; }).then((l) => verifier(!l.length, `${quoi} : tout tient et se touche (${l})`));
  for (const [cas, pays] of [['sans', sans], ['avec', avec]]) {
    const o = await paysNeuf(vue, `atelier-${cas}`, undefined, texte(pays.e));
    const { page, t, lire, photo } = o;
    await lire(() => window.jeu.session.partie.reglerVitesse(0));
    await t.bouton('Agir', '.outils');
    await lire((id) => { const { session: s } = window.jeu; if (!s.toits.has(id)) s.basculerToitDe(id); }, pays.maison);
    const devant = async (type) => { await lire(() => window.jeu.session.ouvrir(null)); await o.autour(pays.ou[type], 4); await o.attendre(500); };
    /** La règle de toutes les fenêtres (`royaume/GUIDE.md`) : la moitié de l'écran au plus, sauf couché ; le titre reste, un fondu et un petit trait disent s'il reste à voir. */
    const regle = async (type) => {
      const mesurer = () => lire(() => {
        const [t, c, e, f] = ['.tiroir', '.tiroir > .place', '.tete-atelier', '.tiroir > .fil-suite'].map((x) => document.querySelector(x));
        const [r, q, z] = [t, e, f].map((x) => x.getBoundingClientRect());
        return { part: Math.round((1000 * r.height) / innerHeight) / 10, reste: c.scrollHeight - c.clientHeight, titre: Math.round(q.top - r.top), bas: c.classList.contains('suite-apres'), haut: +getComputedStyle(e, '::after').opacity, fil: z.height > 20 && z.top >= q.bottom && z.bottom <= r.bottom };
      });
      const m = await mesurer();
      if (vue !== 'paysage') verifier(m.part <= 49.2, `${type} : la moitié de l’écran au plus (${JSON.stringify(m)})`);
      verifier(m.reste > 4 ? m.bas && !m.haut && m.fil : !m.bas && !m.fil, `${type} : le fondu et le petit trait disent s’il reste à voir (${JSON.stringify(m)})`);
      if (m.reste <= 4) return;
      await lire(() => { const c = document.querySelector('.tiroir > .place'); c.scrollTop = c.scrollHeight; });
      await o.attendre(300);
      const b = await mesurer();
      verifier(b.haut === 1 && !b.bas && b.fil && b.titre === m.titre, `${type} : au bout de la liste, le titre est resté et le fondu est sous lui (${JSON.stringify(b)})`);
      await lire(() => { document.querySelector('.tiroir > .place').scrollTop = 0; });
      await o.attendre(300);
    };
    for (const type of ['four_banal', 'four_fondeur', 'cuve_tanneur', 'enclume', 'metier_tisser']) {
      await devant(type);
      await ouvrirAtelier(o, pays.ou[type]);
      await o.attendre(400);
      await debordent(o, type);
      await regle(type);
      await photo(`${cas}-${type}`);
    }
    // Tenir le doigt (ou le clic droit) : la même fenêtre, sans petit menu.
    await devant('metier_tisser');
    const p = await o.m(pays.ou.metier_tisser.x, pays.ou.metier_tisser.y);
    if (o.ordi) await page.mouse.click(p.x, p.y, { button: 'right' });
    else { const d = await o.contexte.newCDPSession(page); await d.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] }); await page.waitForTimeout(800); await d.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
    await o.attendre(500);
    verifier((await page.locator('.atelier').isVisible()) && !(await page.locator('.roulette').isVisible()), 'tenir le doigt ouvre la même fenêtre');
    verifier(/Tissu de laine/.test(await o.carte()), `le métier à tisser (${await o.carte()})`);
    // Deux d'un coup, puis où il en est.
    if (o.ordi) {
      // Un clic, puis Espace : le temps repart, le bouton n'est pas rappuyé.
      await toucherAtelier(o, 'chose/tissu_laine');
      await page.keyboard.press('Space');
      await o.attendre(300);
      verifier(await lire(() => window.jeu.session.partie.etat.horloge.vitesse > 0 && !!document.querySelector('.detail-atelier')), 'Espace règle le temps, et ne rappuie pas sur le bouton cliqué');
      await page.keyboard.press('Space');
      await o.attendre(300);
      verifier(await lire(() => window.jeu.session.partie.etat.horloge.vitesse === 0), 'Espace arrête le temps');
      await toucherAtelier(o, 'chose/tissu_laine');
    }
    await toucherAtelier(o, 'chose/tissu_laine');
    await toucherAtelier(o, 'combien/+');
    await photo(`${cas}-depliee`);
    await toucherAtelier(o, 'commander-n/tissu_laine');
    const la = (type) => lire((id) => { const { fournees, file = [] } = window.jeu.session.partie.etat.simulation.fours; return { cours: fournees.find((x) => x.objetId === id), file: file.filter((x) => x.objetId === id) }; }, pays.ou[type].id);
    // Avec le tisserand, il s'y était parfois déjà mis de lui-même : ce sont alors deux de plus.
    const f = await la('metier_tisser');
    verifier(f.cours?.recette === 'tissu_laine' && f.file[0]?.combien >= 1, `deux tissus commandés (${JSON.stringify(f)})`);
    // Autre chose à la suite : il manque du fil, il attend sans rien bloquer.
    await commanderAtelier(o, 'Tissu de fil');
    await toucherAtelier(o, 'ouvrage/cours');
    await toucherAtelier(o, 'rangee/suite');
    verifier(/Tissu de laine, [23] fois.*Ensuite 1.*Tissu de fil Attend : fil de laine/.test(await o.carte()), `la file se lit (${await o.carte()})`);
    await toucherAtelier(o, `suite/${(await la('metier_tisser')).file.at(-1).id}`);
    await debordent(o, 'un ouvrage en cours');
    await photo(`${cas}-en-cours`);
    await toucherAtelier(o, 'ouvrage/cours');
    await toucherAtelier(o, 'cours/priorite');
    verifier((await lire((id) => window.jeu.session.partie.etat.simulation.fours.fournees.find((x) => x.objetId === id).priorite, pays.ou.metier_tisser.id)) === 3, 'en priorité');
    // Garder du tissu : le même réglage que dans Réserves.
    await toucherAtelier(o, 'garder/+');
    verifier((await lire(() => window.jeu.session.partie.etat.simulation.entrepots?.reduce((n, e) => n + (e.regles.tissu?.garder ?? 0), 0))) > 0, 'une quantité à garder est réglée');
    await photo(`${cas}-garder`);
    await toucherAtelier(o, 'cours/annuler');
    verifier(!(await la('metier_tisser')).cours && (await la('metier_tisser')).file.length === 1, `on y a renoncé, à ses deux tours (${JSON.stringify(await la('metier_tisser'))})`);
    if (cas === 'sans') {
      // Personne ne sait fondre : on commande d'avance.
      await devant('four_fondeur');
      await ouvrirAtelier(o, pays.ou.four_fondeur);
      await commanderAtelier(o, 'Fer');
      verifier(/En attente 1 ×4 Fer En attente d’un fondeur/.test(await o.carte()), `commandé d’avance (${await o.carte()})`);
      await photo('sans-d-avance');
      // Et l'on en fait venir un : l'avis s'écrit d'ici, et se retire d'ici.
      await toucherAtelier(o, 'avis/clouer');
      verifier(/L’avis est écrit.*va le clouer.*Retirer/.test(await o.carte()) && (await lire(() => window.jeu.session.partie.etat.simulation.avis?.at(-1)?.cherche)) === 'fondeur', `l’avis qui cherche un fondeur (${await o.carte()})`);
      await debordent(o, 'l’avis');
      await photo('sans-avis');
    }
    if (cas === 'avec') {
      // Le pain : par le boulanger, ou par toi.
      await devant('four_banal');
      await ouvrirAtelier(o, pays.ou.four_banal);
      await toucherAtelier(o, 'chose/pain');
      await toucherAtelier(o, 'qui/joueur');
      await photo('avec-qui');
      await commanderAtelier(o, 'Pain');
      // La farine peut être dans les bras de qui la range : il attend alors qu'elle soit posée.
      verifier(((x) => (x.cours ?? x.file[0])?.pour)(await la('four_banal')) === 'joueur', `c’est toi qui t’y mets (${JSON.stringify(await la('four_banal'))})`);
      // Du bronze : plus de cent pièces de matières.
      await devant('four_fondeur');
      await ouvrirAtelier(o, pays.ou.four_fondeur);
      // Il manque du cuivre, que ce four sait faire : « Les deux ».
      await o.page.locator('.atelier [data-cle="deux/bronze"]').scrollIntoViewIfNeeded();
      await debordent(o, 'les faire d’abord');
      await toucherAtelier(o, 'deux/bronze');
      verifier(/les faire d’abord/.test(await o.carte()) && /Commander les deux \?/.test(await o.carte()) && !(await la('four_fondeur')).cours, 'on demande « Oui »');
      await photo('avec-oui');
      // Refermée puis rouverte : la question n'a pas attendu.
      await lire(() => { const { session } = window.jeu; session.tiroir = null; session.version++; });
      await page.locator('.atelier').waitFor({ state: 'hidden', timeout: 5000 });
      await o.attendre(300);
      await ouvrirAtelier(o, pays.ou.four_fondeur);
      verifier(!(await page.locator('.atelier [data-cle="oui/deux/bronze"]').count()), 'la question ne revient pas quand on rouvre la fenêtre');
      await toucherAtelier(o, 'deux/bronze');
      // La question reste ouverte, le temps court six heures (à l'ordinateur, avec Espace) : « Oui » donne l'ordre maintenant, et ne défait rien.
      const instant = () => lire(() => { const { simulation: x } = window.jeu.session.partie.etat; return { pas: x.pas, laine: x.stocks.reduce((n, q) => n + (q.contenu.laine ?? 0), 0), etain: x.stocks.reduce((n, q) => n + (q.contenu.etain ?? 0), 0), fait: JSON.stringify(x.bilan.fabrique) }; });
      const depart = await instant();
      if (o.ordi) await page.keyboard.press('Space');
      else await lire(() => window.jeu.session.partie.reglerVitesse(1));
      await lire(() => { const { partie } = window.jeu.session; if (partie.etat.horloge.vitesse > 0) partie.reglerVitesse(3); });
      await page.waitForFunction((n) => window.jeu.session.partie.etat.simulation.pas >= n, depart.pas + 360, { timeout: 120000 });
      if (o.ordi) await page.keyboard.press('Space');
      else await lire(() => window.jeu.session.partie.reglerVitesse(0));
      await o.attendre(300);
      verifier(await lire(() => window.jeu.session.partie.etat.horloge.vitesse === 0), 'le temps est arrêté');
      verifier(await page.locator('.atelier [data-cle="oui/deux/bronze"]').isVisible(), 'la question est toujours là');
      const juste = await instant();
      // Trois touchers d'un même élan, au même endroit : un seul ordre, et la ligne ne s'en va pas sous le doigt.
      const oui = page.locator('.atelier [data-cle="oui/deux/bronze"]');
      await oui.evaluate((e) => e.scrollIntoView({ block: 'center' }));
      await o.attendre(200);
      const b = await oui.boundingBox();
      const doigt = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
      const hautDe = () => lire(() => document.querySelector('.atelier [data-cle="chose/bronze"]').getBoundingClientRect().top);
      const la0 = await hautDe();
      for (let k = 0; k < 3; k++) await (o.ordi ? page.mouse.click(doigt.x, doigt.y) : page.touchscreen.tap(doigt.x, doigt.y));
      await o.attendre(700);
      // Tout au bout, la liste ne peut plus descendre : elle s'arrête là, et l'élan du doigt ne compte pas.
      const auBout = await lire(() => { const l = document.querySelector('.atelier').parentElement; return l.scrollTop + l.clientHeight >= l.scrollHeight - 1; });
      verifier(auBout || Math.abs((await hautDe()) - la0) < 12, `la liste ne bouge pas sous le doigt (${la0}, ${await hautDe()})`);
      verifier(((x) => x.cours?.recette === 'cuivre' && x.file.length === 2 && x.file[0].id === x.cours.commande && x.file[1].recette === 'bronze' && x.file[1].combien === 1)(await la('four_fondeur')), `trois touchers, un seul ordre (${JSON.stringify(await la('four_fondeur'))})`);
      const ensuite = await instant();
      verifier(JSON.stringify(ensuite) === JSON.stringify(juste) && juste.pas >= depart.pas + 360, `« Oui » ne défait rien (${JSON.stringify([depart, juste, ensuite])})`);
      const x = await la('four_fondeur');
      verifier((x.cours ?? x.file[0])?.recette === 'cuivre' && x.file.at(-1)?.recette === 'bronze' && /Après le cuivre/.test(await o.carte()), `le cuivre, puis le bronze (${JSON.stringify(x)})`);
      await photo('avec-les-deux');
    }
    // La nuit, et le plus petit écran.
    await lire(() => window.jeu.session.partie.reglerHeure(23));
    if (vue === 'portrait') await page.setViewportSize({ width: 320, height: 568 });
    await o.attendre(900);
    await devant('metier_tisser');
    await ouvrirAtelier(o, pays.ou.metier_tisser);
    await o.attendre(700);
    await debordent(o, 'le plus petit écran, la nuit');
    await photo(`${cas}-nuit`);
    // Échap la ferme.
    await page.keyboard.press('Escape');
    await o.attendre(300);
    verifier(!(await page.locator('.atelier').isVisible()) && (await lire(() => window.jeu.session.outil)) === 'agir', 'Échap ferme la fenêtre, et rien d’autre');
    await o.contexte.close();
  }
  console.log(`La fenêtre d’un atelier : au toucher et au doigt tenu, avec et sans artisan, commander à la suite, d’avance, choisir qui, garder, jour et nuit (${vue}).`);
}
/** Un seul gabarit : la fenêtre de CHAQUE atelier, au repos puis au travail, avec les mêmes blocs aux mêmes places. Les captures côte à côte viennent d'ici. */
async function gabarit(vue) {
  const v = await createServer({ logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
  const [M, c, A] = await Promise.all(['/src/modele/index.ts', '/src/carte/index.ts', '/src/jeu/banc/ateliers.ts'].map((x) => v.ssrLoadModule(x)));
  M.brancherCarte(c.generateur, c.climatPour);
  const pays = [...A.TOUS_LES_ATELIERS, ...A.CONSERVOIRS].map((type) => { const x = A.CONSERVOIRS.includes(type) ? A.unConservoir(type) : A.unAtelier(type); return { ...x, type, texte: JSON.stringify({ nom: type, partie: M.serialiser(x.e) }) }; });
  await v.close();
  const formes = { repos: new Map(), travail: new Map() };
  // Trois à la fois : chacun a sa page.
  const reste = [...pays];
  const jouer = async (x) => {
    const o = await paysNeuf(vue, `gabarit-${x.type}`, undefined, x.texte);
    const { page, t, lire, photo } = o;
    if (vue === 'portrait') await page.setViewportSize({ width: 360, height: 780 });
    await lire(() => window.jeu.session.partie.reglerVitesse(0));
    await t.bouton('Agir', '.outils');
    await lire((id) => { const { session: s } = window.jeu; if (!s.toits.has(id)) s.basculerToitDe(id); }, x.maison);
    await o.autour(x.p, 4);
    await o.attendre(500);
    await ouvrirAtelier(o, x.p);
    // Les blocs, et où commence chaque morceau de la première ligne et de l'ouvrage en cours (px, depuis le bord de la fenêtre).
    const forme = () => lire(() => {
      const f = document.querySelector('.atelier');
      const g = f.getBoundingClientRect().left;
      const ici = (e) => [...e.querySelectorAll('canvas, .nom-atelier, .nom-atelier > *, [data-idee], .geste-r')].map((y) => `${y.dataset.idee ?? (y.localName === 'canvas' ? 'image' : y.className.split(' ')[0])}@${y.closest('.mats-atelier, .infos-atelier') ? '' : Math.round(y.getBoundingClientRect().left - g)}`);
      const sansDoubles = (l) => l.filter((y, i) => y !== l[i - 1]).join(' ');
      return [f.querySelector('.tete-atelier'), f.querySelector('.cours-atelier'), f.querySelector('.chose-atelier')].map((e) => sansDoubles(ici(e))).join(' | ');
    });
    await o.attendre(400);
    formes.repos.set(x.type, await forme());
    await photo('repos');
    await toucherAtelier(o, await lire(() => document.querySelector('.chose-atelier .geste-r').dataset.cle));
    if (await page.locator('.atelier [data-cle^="oui/"]').count()) await toucherAtelier(o, await lire(() => document.querySelector('.atelier [data-cle^="oui/"]').dataset.cle));
    await toucherAtelier(o, 'ouvrage/cours');
    await lire(() => { document.querySelector('.tiroir > .place').scrollTop = 0; });
    await o.attendre(3500);
    formes.travail.set(x.type, await forme());
    await photo('travail');
    await o.contexte.close();
  };
  await Promise.all([0, 1, 2].map(async () => { for (let x = reste.shift(); x; x = reste.shift()) await jouer(x); }));
  for (const [quand, l] of Object.entries(formes)) {
    const sortes = new Set(l.values());
    verifier(sortes.size === 1 && l.size === pays.length, `les ${pays.length} ateliers ont la même forme, ${quand} (${JSON.stringify([...l])})`);
  }
  console.log(`Les ${pays.length} ateliers : la même fenêtre, au repos et au travail (${vue}).`);
}
/** Les ateliers de l'élevage : chacun se pose au doigt depuis Construire, se bâtit, se lance depuis sa fiche et donne ce qu'il doit ; puis les ruches, l'étal, et cinq métiers qui s'y mettent seuls. */
async function ateliers(vue) {
  const { cote, ouvrage, seuls } = await preparerFermes();
  let o = await paysNeuf(vue, 'ateliers', undefined, ouvrage);
  let { page, t, lire, photo } = o;
  const logis = { x: cote.x + 2.5, y: cote.y + 2.5 };
  const cuve = { x: cote.x + 1, y: cote.y + 21 };
  const bilan = (quoi, r) => lire(([q, x]) => window.jeu.session.partie.etat.simulation.bilan[q][x] ?? 0, [quoi, r]);
  const etat = (type) => lire((x) => { const s = window.jeu.session.partie.etat; const id = [...s.exterieurs, ...s.meubles].find((e) => e.type === x)?.id; return s.simulation.fours.fournees.find((f) => f.objetId === id)?.etape ?? 'vide'; }, type);
  const toit = (ouvert) => lire((v) => { const { session: s } = window.jeu; const id = s.partie.etat.simulation.fours && s.partie.etat.maisons.at(-1).id; s.ouvrir(null); if (s.toits.has(id) !== v) s.basculerToitDe(id); }, ouvert);
  const pause = (v) => lire((x) => window.jeu.session.partie.reglerVitesse(x), v);
  // Dehors : la cuve.
  await t.main.section('ateliers');
  await t.main.modele('Cuve de tanneur');
  await o.autour(cuve, 6);
  await t.toucher(await o.m(cuve.x, cuve.y));
  await photo('cuve-en-main');
  await t.main.finir();
  // Dans le logis : les trois autres, rangés sous Établis.
  await t.main.section('dormir');
  await o.attendre(500);
  const places = { Rouet: { x: cote.x + 1.4, y: cote.y + 3.2 }, 'Moule à chandelles': { x: cote.x + 4, y: cote.y + 3 }, 'Égouttoir à fromage': { x: cote.x + 4, y: cote.y + 4.55 } };
  for (const [nom, p] of Object.entries(places)) {
    await t.main.modele(nom);
    await o.autour(logis, 4.2);
    await t.toucher(await o.m(p.x, p.y));
    if (nom === 'Rouet') await photo('rouet-en-main');
    await t.main.finir();
  }
  const types = ['cuve_tanneur', 'rouet', 'moule_chandelles', 'egouttoir'];
  const poses = await lire((l) => { const e = window.jeu.session.partie.etat; return l.filter((x) => [...e.exterieurs, ...e.meubles].some((y) => y.type === x)); }, types);
  verifier(poses.length === 4, `les quatre ateliers sont posés (${poses})`);
  await t.bouton('Agir', '.outils');
  await o.autour(cuve, 6);
  await t.derouler(await o.m(cuve.x, cuve.y));
  verifier(/Cuve de tanneur.*Y travailler/.test(await t.crans()), `son chantier (${await t.crans()})`);
  await photo('cuve-en-chantier');
  await lire(() => window.jeu.session.ouvrir(null));
  verifier(await o.passer(24 * 14, () => !window.jeu.session.partie.etat.simulation.chantiers.length), 'ils sont bâtis');
  await pause(0);
  // Chacun : sa fiche, ce qu'il propose, on lance, il travaille, il rend.
  const tour = async (type, p, recette, produit, q, d) => {
    await pause(0);
    await lire(() => { const { partie } = window.jeu.session; const h = partie.etat.horloge.heure; if (h < 7 || h > 12) partie.reglerHeure(8); });
    if (type !== 'cuve_tanneur') await toit(true);
    await o.autour(p, d);
    await o.attendre(900);
    await ouvrirAtelier(o, p);
    verifier((await o.carte()).includes(recette) && /ferait mieux/.test(await o.carte()), `la fenêtre de ${type} (${await o.carte()})`);
    await photo(`${type}-fiche`);
    const avant = await bilan('fabrique', produit);
    await commanderAtelier(o, recette);
    verifier((await etat(type)) === 'charger', `${type} est lancé`);
    await toucherAtelier(o, 'ouvrage/cours');
    await toucherAtelier(o, 'cours/mener');
    await lire(() => window.jeu.session.ouvrir(null));
    await pause(1);
    verifier(await o.passer(24 * 2, () => window.jeu.session.partie.etat.simulation.fours.fournees.some((f) => f.fait > 0.3 && f.etape === 'charger')), `il travaille à ${type}`);
    await pause(0);
    await o.autour(p, d * 0.8);
    await o.attendre(2500);
    await photo(`${type}-au-travail`);
    await pause(1);
    if (type === 'cuve_tanneur' || type === 'egouttoir') {
      verifier(await o.passer(24 * 2, () => window.jeu.session.partie.etat.simulation.fours.fournees.some((f) => f.etape === 'cuire')), `${type} attend`);
      await pause(0);
      await ouvrirAtelier(o, p);
      verifier(/Se fait tout seul \d+ (h|jours)|Se fait tout seul un jour/.test(await o.carte()), `on lit ce qu’il reste (${await o.carte()})`);
      await photo(`${type}-attend`);
      await lire(() => window.jeu.session.ouvrir(null));
      await pause(1);
    }
    verifier(await o.passer(24 * 9, () => !window.jeu.session.partie.etat.simulation.fours.fournees.length), `${type} a fini`);
    const fait = (await bilan('fabrique', produit)) - avant;
    verifier(Math.abs(fait - q) < 1e-6, `${type} donne ${q} ${produit} à qui n’est pas du métier (${fait})`);
  };
  // Du lait frais : celui du départ a tourné pendant qu'on bâtissait.
  await lire((p) => { const { partie } = window.jeu.session; const e = partie.etat; const { simulation: m } = e; partie.vivre({ ...e, simulation: { ...m, stocks: [...m.stocks, { id: 'lait-frais', genre: 'sol', x: p.x, y: p.y, contenu: { lait: 14 } }], bilan: { ...m.bilan, recolte: { ...m.bilan.recolte, lait: (m.bilan.recolte.lait ?? 0) + 14 } } } }); }, { x: cote.x + 3, y: cote.y + 11 });
  await tour('egouttoir', places['Égouttoir à fromage'], 'Fromage', 'fromage', 1.6, 3);
  await tour('cuve_tanneur', cuve, 'Cuir', 'cuir', 3, 5);
  await tour('rouet', places.Rouet, 'Fil de laine', 'fil', 8, 3);
  await tour('moule_chandelles', places['Moule à chandelles'], 'Chandelles de suif', 'bougies', 6, 3);
  // La ruche.
  const ruche = { x: cote.x + 6, y: cote.y + 9.5 };
  await pause(0);
  await lire(() => window.jeu.session.ouvrir(null));
  await o.autour(ruche, 4);
  await o.attendre(900);
  await t.derouler(await o.m(ruche.x, ruche.y));
  verifier(/Récolter la ruche/.test(await t.crans()), `la ruche est pleine (${await t.crans()})`);
  await photo('ruche');
  await t.cran('Récolter la ruche');
  await pause(1);
  verifier(await o.passer(24 * 3, () => (window.jeu.session.partie.etat.simulation.bilan.recolte.miel ?? 0) >= 6), 'la cire et le miel sont pris');
  verifier((await bilan('recolte', 'miel')) === 6, 'six pots de miel');
  // Royaume, Domaine : l'image du fil.
  await pause(0);
  await t.bouton('Royaume', '.outils');
  await versPage(o, 'Domaine', 'Réserves');
  await o.attendre(400);
  verifier(/Fil de laine/.test(await page.locator('.royaume').innerText()), 'Domaine montre le fil');
  // La page se refait de temps en temps : on fait défiler d'un seul geste.
  await lire(() => [...document.querySelectorAll('.royaume *')].find((e) => !e.children.length && e.textContent === 'Fil de laine')?.scrollIntoView({ block: 'center' }));
  await photo('biens-fil');
  await page.locator('.royaume .retour').click();
  const garde = await lire(() => JSON.stringify([window.jeu.session.partie.etat.simulation.elevage.ruches, window.jeu.session.partie.etat.simulation.fours]));
  await o.recharger();
  verifier((await lire(() => JSON.stringify([window.jeu.session.partie.etat.simulation.elevage.ruches, window.jeu.session.partie.etat.simulation.fours]))) === garde, 'tout revient après rechargement');
  await o.contexte.close();
  // Cinq métiers, et pas un ordre.
  o = await paysNeuf(vue, 'ateliers-seuls', undefined, seuls);
  ({ page, t, lire, photo } = o);
  await t.bouton('Agir', '.outils');
  await lire(() => { const { session: s } = window.jeu; const id = s.partie.etat.maisons.at(-1).id; if (!s.toits.has(id)) s.basculerToitDe(id); });
  verifier(await o.passer(24 * 2, () => window.jeu.session.partie.etat.simulation.personnes.filter((p) => p.activite.cle?.startsWith('d:four/') && p.activite.genre === 'travailler' && p.activite.etape === 'faire').length >= 2), 'deux d’entre eux sont à l’ouvrage en même temps');
  await lire(() => window.jeu.session.partie.reglerVitesse(0));
  await o.autour({ x: cote.x + 2.5, y: cote.y + 2.5 }, 3.4);
  await o.attendre(2500);
  await photo('chacun-a-son-ouvrage');
  await ouvrirAtelier(o, { x: cote.x + 1.2, y: cote.y + 3.2 });
  verifier(/travaille sans ordre/.test(await o.carte()), `on peut lui dire d’attendre (${await o.carte()})`);
  await photo('attendre-mes-ordres');
  await lire(() => { window.jeu.session.ouvrir(null); window.jeu.session.partie.reglerVitesse(1); });
  const voulu = () => { const { simulation: s } = window.jeu.session.partie.etat; const f = s.bilan.fabrique; return s.bilan.recolte.cire >= 8 && f.cuir >= 4 && f.fil >= 10 && f.fromage >= 2 && f.bougies >= 8 && s.personnes.every((p) => !p.ordres.length); };
  verifier(await o.passer(24 * 9, voulu), `cire, cuir, fil, fromage et bougies sans un ordre (${JSON.stringify(await lire(() => { const { simulation: s } = window.jeu.session.partie.etat; return [s.bilan.fabrique, s.bilan.recolte.cire]; }))})`);
  await o.contexte.close();
  console.log(`Les ateliers : bâtis au doigt, lancés, au travail, finis ; la ruche ; et cinq métiers sans un ordre (${vue}).`);
}

/** On arrive avec une maison en pièces : la monter, prendre le lit, suivre les premiers pas ; puis tracer plus grand que le lot. */
async function caravane(vue) {
  const o = await paysNeuf(vue, 'caravane');
  const { page, t, m, lire, photo, autour, depart: d } = o;
  const invite = async () => (await page.locator('.invite').innerText()).replace(/\s+/g, ' ');
  verifier(/Ma caravane.*16 m Murs.*1 Porte.*2 Fenêtres.*1 Lit.*1\. Monter ma maison.*2\. Mon puits.*Poser mon lit : quand le toit sera posé.*4\. Mon feu.*5\. Mon champ/.test(await invite()), `le panneau de départ (${await invite()})`);
  verifier(await lire(() => { const p = document.querySelector('.debuts'); const b = p.getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight && p.scrollHeight <= p.clientHeight + 1; }), 'le panneau tient en entier');
  await photo('depart');
  await t.bouton('1. Monter ma maison', '.invite');
  verifier(/14 sur 16 m/.test(await o.bandeau()), `ce que l’on prend (${await o.bandeau()})`);
  const chariot = await lire(() => { const { caravane: c } = window.jeu.session.partie.etat.simulation; return { x: c.x, y: c.y }; });
  const [dx, dy] = [chariot.x > d.x + 20 ? 10 : 30, chariot.y > d.y + 20 ? 10 : 30];
  const chez = { x: d.x + dx, y: d.y + dy };
  await autour(chez, 6);
  await photo('en-main');
  await t.toucher(await m(chez.x, chez.y));
  verifier((await t.etat()).maisons.length === 1, 'la maison est tracée');
  await t.bouton('Agir', '.outils');
  await autour(chez, 6);
  const jour = async () => { const { horloge: h } = await t.etat(); return (h.jour ?? 0) + h.heure / 24; };
  const j0 = await jour();
  verifier(await o.passer(24 * 6, () => window.jeu.session.partie.etat.simulation.chantiers.every((c) => c.genre !== 'maison')), 'elle est montée');
  verifier((await jour()) - j0 < 4.5, `en quelques jours (${((await jour()) - j0).toFixed(1)})`);
  await o.attendre(900);
  await photo('montee');
  // Dans Construire, le lit dit d'où il vient.
  await t.main.laCase('dormir', 'lit');
  verifier(/Lit de planches\s+Dans ta caravane\s:\s1/.test(await page.locator('.tiroir .pied-k').innerText()) && /p-tout/.test(await page.locator('.vise-k .point-k').getAttribute('class')), `le lit du tiroir (${await page.locator('.tiroir').innerText()})`);
  await photo('lits');
  await t.bouton('Agir', '.outils');
  // Le panneau des débuts : le lit s'y prend, par son bouton ou par la case de la caravane ; la mesure de fluidité ne le couvre pas.
  const toucherSel = (sel) => (o.ordi ? page.locator(sel).click() : page.locator(sel).tap());
  verifier(await page.locator('.fluidite').isVisible(), 'la mesure est là');
  for (const sel of ['.debuts .piece-charge', '.debuts .principal:has-text("Poser mon lit")']) {
    verifier(!(await page.locator('.debuts').isVisible()), 'le panneau ne se rouvre pas seul');
    await toucherSel('.pastille-debuts');
    await o.attendre(300);
    verifier(await page.locator('.fluidite').isVisible() && (await lire(() => { const [a, b] = ['.pastille-fluidite', '.debuts'].map((x) => document.querySelector(x).getBoundingClientRect()); return a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top; })), 'la mesure reste visible, sans toucher le panneau');
    await photo('panneau');
    await toucherSel(sel);
    await o.attendre(300);
    verifier(/Lit de ta caravane|Lit/.test(await o.bandeau()) && (await lire(() => window.jeu.session.main?.type)) === 'lit_planches', 'le lit est en main');
    await photo('lit-en-main');
    await t.main.renoncer();
    await t.bouton('Agir', '.outils');
  }
  await toucherSel('.pastille-debuts');
  await toucherSel('.debuts > .fermer');
  await o.attendre(200);
  verifier(!(await page.locator('.debuts').isVisible()), 'la croix replie le panneau');
  await lire(() => document.querySelector('.fluidite').remove());
  // La caravane : ce qu'il y reste, et le lit tout monté.
  const la = await lire(() => { const { session: s } = window.jeu; const { caravane: c } = s.partie.etat.simulation; return { x: c.x, y: c.y }; });
  await autour(la, 6);
  await t.derouler(await m(la.x, la.y));
  verifier(/Ma caravane.*Prendre le lit.*Détails/.test(await t.crans()), `la caravane (${await t.crans()})`);
  await photo('caravane');
  await t.cran('Prendre le lit');
  verifier(/Lit/.test(await o.bandeau()), `le lit en main (${await o.bandeau()})`);
  const boite = await lire(() => { const { session: s } = window.jeu; return s.boiteDe({ genre: 'maison', maisonId: s.partie.etat.maisons[0].id }); });
  await autour({ x: (boite.x0 + boite.x1) / 2, y: (boite.y0 + boite.y1) / 2 }, 5);
  await t.toucher(await m(boite.x0 + 0.9, (boite.y0 + boite.y1) / 2));
  await o.attendre(300);
  verifier((await t.etat()).meubles.some((x) => x.type === 'lit_planches') && !(await lire(() => window.jeu.session.main)), 'le lit est posé, et quitte la main');
  await photo('lit-pose');
  await t.bouton('Agir', '.outils');
  verifier(await o.passer(24 * 2, () => !window.jeu.session.partie.etat.simulation.chantiers.length), 'il est à sa place');
  await o.attendre(500);
  verifier(/Débuts 2\/5/.test(await page.locator('.pastille-debuts').innerText()), 'deux pas sur cinq');
  await (o.ordi ? page.locator('.pastille-debuts').click() : page.locator('.pastille-debuts').tap());
  await o.attendre(300);
  verifier((await page.locator('.invite .fait').allInnerTexts()).join().replace(/\s+/g, ' ').trim() === 'Monter ma maison,Poser mon lit', 'la maison et le lit sont cochés');
  await photo('debuts');
  await (o.ordi ? page.locator('.pastille-debuts').click() : page.locator('.pastille-debuts').tap());
  const garde = await lire(() => JSON.stringify(window.jeu.session.partie.etat.simulation.caravane.maisons));
  await o.recharger();
  verifier((await lire(() => JSON.stringify(window.jeu.session.partie.etat.simulation.caravane.maisons))) === garde, 'ce qui en est sorti est gardé');
  await o.contexte.close();

  // Un autre pays : tracer plus grand que ce qu'elle porte.
  const u = await paysNeuf(vue, 'caravane-trace');
  await u.t.bouton('Tracer la mienne', '.invite');
  const c2 = await u.lire(() => window.jeu.session.partie.etat.simulation.caravane);
  const [x0, y0] = [u.depart.x + (c2.x > u.depart.x + 20 ? 4 : 24), u.depart.y + 6];
  await u.autour({ x: x0 + 4.5, y: y0 + 2.5 }, 7);
  await u.t.toucher(await u.m(x0, y0));
  await u.t.toucher(await u.m(x0 + 9, y0));
  verifier(/9 sur 16 m/.test(await u.bandeau()) && !(await u.page.locator('.ligne-prix-k i.manque').count()), `neuf mètres sur seize (${await u.bandeau()})`);
  await u.photo('compteur');
  await u.t.toucher(await u.m(x0 + 9, y0 + 5));
  await u.t.toucher(await u.m(x0, y0 + 5));
  verifier((await u.page.locator('.ligne-prix-k i.manque').count()) >= 1, `au-delà, en rouge (${await u.bandeau()})`);
  await u.photo('depasse');
  // Fermée : le plancher du lot, puis de la terre battue ; tout en terre battue d'un toucher.
  await u.t.toucher(await u.m(x0, y0));
  await u.attendre(400);
  verifier(/plancher de ta caravane, le reste en terre battue/.test(await u.bandeau()) && !/planches/.test(await u.bandeau()), `le sol est possible (${await u.bandeau()})`);
  const bouton = u.page.locator('.choix-sol button').first();
  const place = await bouton.boundingBox();
  verifier(place.height >= 44, `le bouton du sol est assez grand (${JSON.stringify(place)})`);
  await u.photo('sol-mixte');
  await bouton[u.ordi ? 'click' : 'tap']();
  await u.attendre(300);
  verifier(!(await u.lire(() => JSON.stringify(window.jeu.session.partie.etat.maisons[0]))).includes('"sol":"bois"'), 'tout est en terre battue');
  await u.photo('sol-terre');
  await u.contexte.close();
  console.log(`On monte la maison de la caravane (${vue}).`);
}

/** L'apparence choisie dans le Menu, le menu entier, et les rubriques du Royaume à portée de pouce. */
async function apparence(vue) {
  const o = await paysNeuf(vue, 'apparence');
  const { page, t, lire, photo } = o;
  await t.toucher(await t.m(o.depart.x + 3, o.depart.y + 3));
  const moment = () => lire(() => document.documentElement.dataset.moment);
  const entier = () => lire(() => {
    const place = document.querySelector('.tiroir .place');
    const zone = place.getBoundingClientRect();
    return [...place.querySelectorAll('button')].filter((b) => b.offsetParent && !b.closest('details:not([open])')).filter((b) => { b.scrollIntoView({ block: 'nearest' }); const r = b.getBoundingClientRect(); return r.bottom > zone.bottom + 1 || r.top < zone.top - 1; }).map((b) => b.textContent);
  });
  for (const [nom, quel] of [['Clair', 'jour'], ['Sombre', 'nuit']]) {
    await t.bouton('Menu', '.outils');
    const h = (await t.etat()).horloge.heure;
    await t.bouton(nom, '.tiroir');
    await o.attendre(500);
    verifier((await moment()) === quel, `${nom} : l’interface suit`);
    verifier(Math.abs((await t.etat()).horloge.heure - h) < 1, 'l’heure du jeu ne change pas');
    verifier((await lire(() => document.querySelector('meta[name="theme-color"]').content)) === (quel === 'nuit' ? '#0e0d16' : '#2b2118'), 'la barre du navigateur suit');
    verifier(!(await entier()).length, `tout le menu s’atteint (${await entier()})`);
    // La feuille glisse au doigt, sans barre ; en portrait, la date et la croix restent en haut.
    const place = () => lire(() => { const m = document.querySelector('.menu-std'); const p = m.scrollHeight > m.clientHeight + 1 ? m : m.closest('.place'); return { haut: p.scrollTop, trop: p.scrollHeight - p.clientHeight, barre: getComputedStyle(p).scrollbarWidth, large: m.scrollWidth - m.clientWidth }; });
    if (!o.ordi) {
      const { width: l, height: h2 } = page.viewportSize();
      await lire(() => { for (const p of document.querySelectorAll('.menu-std, .tiroir .place')) p.scrollTop = 0; });
      const x = vue === 'portrait' ? l / 2 : l * 0.75;
      await t.effleurer({ x, y: h2 * 0.75 }, { x: x + 4, y: h2 * 0.5 });
      await o.attendre(500);
      const p = await place();
      verifier(p.trop > 0 && p.haut > 20 && p.barre === 'none' && p.large <= 1, `la feuille glisse au doigt, sans barre (${JSON.stringify(p)})`);
      await lire(() => { for (const q of document.querySelectorAll('.menu-std, .tiroir .place')) q.scrollTop = 0; });
    }
    await photo(`menu-${quel}`);
    await lire(() => window.jeu.session.ouvrir(null));
    await o.attendre(200);
    await t.bouton('Royaume', '.outils');
    await o.attendre(700);
    const places = await lire(() => { const b = document.querySelector('.royaume .onglets').getBoundingClientRect(); return { x: b.x, y: b.y, d: b.right, b: b.bottom, l: innerWidth, h: innerHeight, dernier: document.querySelector('.royaume .onglets button:last-child').getBoundingClientRect().right }; });
    // Sur ordinateur, en haut du panneau, à gauche de la colonne.
    verifier(o.ordi ? places.y < places.h * 0.25 && places.b - places.y < 60 && places.d < places.l - 100 && places.dernier <= places.d : vue === 'portrait' ? places.b === places.h && places.y > places.h * 0.85 && places.dernier <= places.l : places.d === places.l && places.x > places.l * 0.8, `les rubriques sont à leur place (${JSON.stringify(places)})`);
    await photo(`royaume-${quel}`);
    if (!o.ordi && quel === 'jour') {
      const actif = () => page.locator('.royaume .onglets [aria-pressed="true"]').innerText();
      const [l, h2] = [page.viewportSize().width, page.viewportSize().height];
      // Glisser au-delà de la première page ne mène nulle part. D'une page à l'autre : l'essai « rangs ».
      await t.effleurer({ x: l * 0.25, y: h2 / 2 }, { x: l * 0.7, y: h2 / 2 + 6 });
      verifier((await actif()).trim() === 'Aujourd’hui', `avant la première page, rien (${await actif()})`);
      await t.glisser([{ x: l / 2, y: h2 * 0.7 }, { x: l / 2 + 10, y: h2 * 0.35 }]);
      verifier((await actif()).trim() === 'Aujourd’hui', 'de bas en haut, la page défile');
    }
    await page.locator('.royaume .retour').click();
    await o.attendre(300);
  }
  await o.recharger();
  verifier((await moment()) === 'nuit', 'le choix est retenu');
  // Fermer : retoucher Menu, ou toucher la carte, ramène en Agir ; la croix ne change pas de mode.
  const ou = () => lire(() => { const { session: s } = window.jeu; return `${s.outil}/${s.tiroir}/${s.roulette.ouverte}`; });
  const enRegarder = () => lire(() => window.jeu.session.changerOutil('regarder'));
  const { width: large, height: haute } = page.viewportSize();
  await enRegarder();
  await t.bouton('Menu', '.outils');
  if (vue === 'portrait') { await page.locator('.outils[data-etage] button', { hasText: 'Menu' }).tap(); await o.attendre(300); verifier((await ou()) === 'agir/null/false', `retoucher Menu ramène en Agir (${await ou()})`); await enRegarder(); await t.bouton('Menu', '.outils'); }
  await t.toucher(vue === 'portrait' ? { x: large * 0.8, y: haute * 0.27 } : { x: large * 0.2, y: haute * 0.6 });
  verifier((await ou()) === 'agir/null/false', `toucher la carte ferme le Menu, en Agir (${await ou()})`);
  await enRegarder();
  await t.bouton('Menu', '.outils');
  await (o.ordi ? page.locator('.tiroir .fermer').click() : page.locator('.tiroir .fermer').tap());
  await o.attendre(300);
  verifier((await ou()) === 'regarder/null/false', `la croix ferme seulement (${await ou()})`);
  // Sauvegarder : deux phrases et Copier ; le long texte ne paraît que si la copie est refusée.
  await o.contexte.grantPermissions(['clipboard-read', 'clipboard-write']);
  await t.bouton('Menu', '.outils');
  await t.bouton('Copier', '.tiroir');
  const fenetre = page.locator('.dialogue');
  const action = fenetre.locator('.principal:enabled');
  await action.waitFor();
  verifier(/s’enregistre toute seule/.test(await fenetre.innerText()) && !(await fenetre.locator('textarea').isVisible()), `deux phrases, pas de long texte (${await fenetre.innerText()})`);
  await photo('sauvegarder');
  await (o.ordi ? action.click() : action.tap());
  await o.attendre(300);
  verifier(/C’est copié/.test(await fenetre.innerText()) && /Copier encore/.test(await fenetre.innerText()) && !(await fenetre.locator('textarea').isVisible()), `copiée (${await fenetre.innerText()})`);
  verifier((await lire(() => navigator.clipboard.readText())) === (await fenetre.locator('textarea').inputValue()), 'le presse-papiers a la partie entière');
  await lire(() => { document.execCommand = () => false; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(new Error('refusé')) } }); });
  await (o.ordi ? action.click() : action.tap());
  await o.attendre(300);
  verifier(/Le texte est sélectionné/.test(await fenetre.innerText()) && (await fenetre.locator('textarea').isVisible()), 'refusée : le texte paraît, à copier à la main');
  await photo('sauvegarder-refus');
  await t.bouton('Fermer', '.dialogue');
  // L'Aide : les sujets fermés, un geste ouvert, la recherche sans accents.
  await t.bouton('Menu', '.outils');
  const aide = page.locator('.aide');
  const toucherAide = async (b) => { await b.scrollIntoViewIfNeeded(); await (o.ordi ? b.click() : b.tap()); await o.attendre(200); };
  await toucherAide(page.locator('.menu-std [data-cle="menu/aide"]'));
  const rangee = (texte) => aide.locator('.rangee-r:visible', { hasText: texte });
  verifier((await aide.locator('.rangee-r:visible').count()) === (o.ordi ? 11 : 10), `un sujet par rangée (${await aide.locator('.rangee-r:visible').allInnerTexts()})`);
  await toucherAide(rangee('Voisins'));
  await toucherAide(rangee('Leur donner une terre'));
  await toucherAide(rangee('Une maison laissée'));
  verifier((await aide.locator('.geste:visible .dessin-aide svg').count()) === 2 && (await aide.locator('.geste .dessin-aide').first().boundingBox()).width === 92, 'deux gestes ouverts, dessin de 92 pixels');
  await page.waitForFunction(() => document.querySelectorAll('.geste .dessin-aide canvas').length === 2, null, { timeout: 15000 });
  await photo('aide');
  await aide.locator('input').fill('CLOTURE');
  await o.attendre(200);
  verifier(/^\d+ réponses$/.test((await aide.locator('[role="status"]').innerText()).trim()) && /Tracer une clôture/.test(await aide.locator('.rangee-r').first().innerText()), `les titres d’abord (${await aide.locator('.cadre-r').innerText()})`);
  await photo('aide-recherche');
  await aide.locator('input').fill('dragon');
  verifier(/Rien de ce nom/.test(await aide.innerText()), 'rien de ce nom');
  await toucherAide(aide.locator('.effacer-recherche'));
  verifier((await rangee('Commander').count()) === 1, 'vide, on revoit les sujets');
  if (o.ordi) { await aide.locator('input').fill('pain'); await page.keyboard.press('Escape'); verifier(!(await aide.isHidden()) && (await aide.locator('input').inputValue()) === '', 'Échap efface d’abord la recherche'); await page.keyboard.press('Escape'); verifier(await aide.isHidden(), 'Échap referme l’Aide, même depuis la recherche'); }
  else await t.bouton('Retour', '.aide');
  await lire(() => window.jeu.session.ouvrir(null));
  // La triche : une question la première fois, sur place ; le compte ne monte que quand elle sert.
  await t.bouton('Menu', '.outils');
  const dansTriche = async (sel) => { const b = page.locator(`.triche ${sel}`).first(); await b.scrollIntoViewIfNeeded(); await (o.ordi ? b.click() : b.tap()); await o.attendre(250); };
  const triche = () => lire(() => window.jeu.session.partie.etat.simulation.triche ?? null);
  await dansTriche('.rangee-r');
  await dansTriche('[data-cle="triche/allumer"]');
  verifier((await triche()) === null && (await page.locator('.triche').getByText('Allumer la triche ?').isVisible()) && !(await page.locator('.voile').count()), 'la question se pose sur place');
  await dansTriche('[data-cle="triche/oui"]');
  verifier((await triche()).allumee && !(await triche()).fois, 'allumée, elle n’a pas encore servi');
  await photo('triche');
  const pieces = () => lire(() => window.jeu.session.partie.etat.simulation.pieces);
  const avant = await pieces();
  await dansTriche('.puce-triche:nth-child(4)');
  await dansTriche('[data-cle="triche/plus-100"]');
  await dansTriche('[data-cle="triche/donner"]');
  verifier((await pieces()) === avant + 110 && (await triche()).fois === 1, `110 pièces, une fois (${await pieces()}, ${JSON.stringify(await triche())})`);
  await page.locator('.champ-triche').fill('fárine');
  await o.attendre(300);
  verifier(/^Donner : Farine, 110$/.test(await page.locator('[data-cle="triche/donner"]').getAttribute('aria-label')), 'la recherche choisit ce qu’elle montre');
  await page.locator('.champ-triche').fill('zzz');
  verifier(await page.locator('[data-cle="triche/donner"]').isDisabled(), 'rien de ce nom : rien à donner');
  await page.locator('.champ-triche').fill('');
  await dansTriche('[data-cle="triche/eteindre"]');
  verifier(!(await triche()).allumee && (await triche()).fois === 1 && /Éteinte/.test(await page.locator('.triche .rangee-r').innerText()), 'éteinte, la marque reste');
  await page.locator('.champ-triche').evaluate((x) => x.blur());
  await lire(() => window.jeu.session.ouvrir(null));
  await t.bouton('Menu', '.outils');
  await page.locator('.apparence button').last().click();
  await o.attendre(500);
  verifier((await moment()) === ((await t.etat()).horloge.heure > 20 || (await t.etat()).horloge.heure < 5 ? 'nuit' : 'jour'), 'selon l’heure du jeu');
  await o.contexte.close();
  console.log(`Clair, sombre, et le Royaume sous le pouce (${vue}).`);
}

/** Un pays abîmé exprès : l'écran d'incident rend toujours un chemin pour rejouer. */
async function secours(vue) {
  const o = await paysNeuf(vue, 'secours');
  const { page, t, lire, photo } = o;
  const avantFautes = erreurs.length;
  await o.prendreHutte();
  await o.attendre(300);
  await o.autour({ x: o.depart.x + 12, y: o.depart.y + 12 });
  await o.poser({ x: o.depart.x + 12, y: o.depart.y + 12 });
  const { huttes } = o;
  verifier((await huttes()) === 1, 'une hutte est posée');
  // Une copie se garde de temps en temps, quand le jeu tourne sans faute : on attend celle qui contient la hutte. Une date ne le dirait pas.
  const copieAvecHutte = () => lire(async () => {
    const demander = (q) => new Promise((oui, non) => { q.onsuccess = () => oui(q.result); q.onerror = () => non(q.error); });
    const base = await demander(indexedDB.open('royaume-medieval', 1));
    try {
      const q = base.transaction('sauvegardes').objectStore('sauvegardes');
      const cle = (await demander(q.getAllKeys())).find((k) => String(k).startsWith('secours/'));
      if (!cle) return false;
      const { partie } = JSON.parse(await demander(q.get(cle)));
      const marque = 'ROYAUME1:';
      if (!partie.startsWith(marque)) return partie.includes('hutte_branches');
      const octets = Uint8Array.from(atob(partie.slice(marque.length)), (c) => c.charCodeAt(0));
      return (await new Response(new Blob([octets]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text()).includes('hutte_branches');
    } finally {
      base.close();
    }
  });
  // Après une écriture lente, le jeu se repose cinquante fois sa durée.
  let gardee = false;
  for (let i = 0; i < 90 && !(gardee = await copieAvecHutte()); i++) await o.attendre(1000);
  verifier(gardee, 'une copie de secours garde la hutte');
  const casser = () => lire(() => { const { partie } = window.jeu.session; partie.vivre({ ...partie.etat, exterieurs: null }); });
  await casser().catch(() => {});
  await page.waitForSelector('.incident', { timeout: 30000 });
  await page.locator('.incident button', { hasText: 'dernière version saine' }).waitFor({ timeout: 10000 });
  await o.attendre(300);
  await page.screenshot({ path: join(sortie, `secours-${vue}-incident.png`) });
  const dit = (await page.locator('.incident').innerText()).replace(/\s+/g, ' ');
  verifier(/Recharger.*Revenir à la dernière version saine.*Garder mes constructions seulement.*Copier la partie/.test(dit), `tous les chemins sont là (${dit})`);
  await page.locator('.incident button', { hasText: 'dernière version saine' }).click();
  await page.waitForFunction(() => window.jeu?.session?.partie.etat.exterieurs?.some((e) => e.type === 'hutte_branches') && window.jeu.boucle.sante().images > 5, null, { timeout: 60000 });
  await photo('repris');
  verifier((await huttes()) === 1 && !(await page.locator('.incident').count()), 'le pays est revenu, avec sa hutte');
  verifier((await lire(() => window.jeu.session.partie.etat.horloge.vitesse)) > 0, 'le temps y court : la pause de Construire n’est pas dans la copie');
  // La sauvegarde elle-même est redevenue saine.
  await o.recharger();
  verifier((await huttes()) === 1, 'il s’ouvre aussi après un rechargement');
  // Les deux ennuis à la fois : le jeu tombe en panne en jouant, et la sauvegarde ordinaire ne se lit plus. Le bouton rend le pays, à côté de celui qui est abîmé.
  gardee = false;
  for (let i = 0; i < 90 && !(gardee = await copieAvecHutte()); i++) await o.attendre(1000);
  verifier(gardee, 'la copie de secours garde toujours la hutte');
  await casser().catch(() => {});
  await page.locator('.incident button', { hasText: 'dernière version saine' }).waitFor({ timeout: 30000 });
  await o.attendre(300);
  const abimes = await lire(async () => {
    const attendre = (q) => new Promise((oui, non) => { q.onsuccess = () => oui(q.result); q.onerror = () => non(q.error); });
    const base = await attendre(indexedDB.open('royaume-medieval', 1));
    try {
      const q = base.transaction('sauvegardes', 'readwrite').objectStore('sauvegardes');
      const cles = (await attendre(q.getAllKeys())).map(String).filter((k) => /^pays-(?!liste)/.test(k));
      for (const k of cles) await attendre(q.put('abîmé exprès', k));
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && /pays-(?!liste)/.test(k)) localStorage.setItem(k, 'abîmé exprès'); }
      return cles;
    } finally {
      base.close();
    }
  });
  verifier(abimes.length > 0, `la sauvegarde ordinaire est illisible (${abimes})`);
  await page.locator('.incident button', { hasText: 'dernière version saine' }).click();
  await page.waitForFunction(() => window.jeu?.session?.partie.etat.exterieurs?.some((e) => e.type === 'hutte_branches') && window.jeu.boucle.sante().images > 5, null, { timeout: 60000 });
  await photo('deux-ennuis');
  verifier((await huttes()) === 1 && !(await page.locator('.incident').count()), 'les deux ennuis à la fois : le pays revient quand même');
  // Les gens seuls sont illisibles : on garde au moins ce qui est bâti.
  // Le temps doit courir : sans lui, les règles ne tournent pas et rien ne tombe en panne.
  await lire(() => { const { partie } = window.jeu.session; partie.reglerVitesse(1); const e = partie.etat; Object.defineProperty(e.simulation, 'pas', { get() { throw new Error('essai : règles en panne'); } }); }).catch(() => {});
  await page.waitForSelector('.incident', { timeout: 30000 });
  // La partie se copie depuis l'écran d'incident, et le texte est entier.
  await page.locator('.incident button', { hasText: 'Copier la partie' }).click();
  await page.locator('.dialogue .principal:enabled', { hasText: 'Copier' }).waitFor({ timeout: 10000 });
  const texte = await page.locator('.dialogue textarea').inputValue();
  verifier(texte.length > 200, `le texte de la partie est là (${texte.length})`);
  await page.locator('.voile .dialogue', { has: page.locator('textarea') }).locator('button', { hasText: 'Copier' }).click();
  await o.attendre(300);
  verifier(/C’est copié|Le texte est sélectionné/.test(await page.locator('.dialogue .mot').innerText()), 'la copie se confirme');
  await page.screenshot({ path: join(sortie, `secours-${vue}-copier.png`) });
  await page.locator('.voile .dialogue', { has: page.locator('textarea') }).locator('button', { hasText: 'Fermer' }).click();
  await page.locator('.incident button', { hasText: 'Garder mes constructions' }).click();
  await page.waitForFunction(() => window.jeu?.boucle?.sante().images > 5 && !document.querySelector('.incident') && window.jeu.session.partie.etat.simulation?.pas >= 0, null, { timeout: 60000 });
  verifier((await huttes()) === 1, 'la hutte est restée');
  await o.recharger();
  verifier((await huttes()) === 1 && (await lire(() => window.jeu.session.partie.etat.simulation.personnes.length)) === 1, 'tout est là après un rechargement');
  // Les fautes provoquées ici sont voulues.
  erreurs.length = avantFautes;
  await photo('constructions');
  await o.contexte.close();
  console.log(`Un pays abîmé se rouvre toujours (${vue}).`);
}

/** La soif et les métiers : les jauges, l'alerte et son bouton, boire, la caravane, une cruche ; une spécialité, une leçon, changer de métier ; un pays sans eau. */
ALLUME.soif = 'soif,metiers';
async function soif(vue) {
  const o = await paysNeuf(vue, 'soif');
  const { page, t, m, lire, photo, autour } = o;
  const poser = (quoi, arg) => lire(([code, a]) => { const { partie } = window.jeu.session; const present = new Function('e', 'a', `return (${code})(e, a);`)(partie.etat, a); partie.h = { ...partie.h, present }; window.jeu.session.version++; }, [quoi.toString(), arg]);
  const pause = (v) => lire((x) => window.jeu.session.partie.reglerVitesse(x), v);
  const moi = (plus) => poser((e, x) => ({ ...e, simulation: { ...e.simulation, personnes: e.simulation.personnes.map((p) => (p.id === 'joueur' ? { ...p, ...x, besoins: { ...p.besoins, ...x.besoins } } : p)) } }), plus);
  const lui = () => lire(() => { const p = window.jeu.session.partie.etat.simulation.personnes.find((x) => x.id === 'joueur'); return { x: p.x, y: p.y }; });
  const menu = (c) => lire((x) => { const { session: s } = window.jeu; s.changerOutil('agir'); s.recolte.ouvrirMenu(x); }, c).then(() => o.attendre(500));
  const fermer = () => lire(() => { const { session: s } = window.jeu; s.roulette.fermer(); s.ouvrir(null); s.montrerFile(false); });
  /** Rien n'est coupé parmi ce que l'on lit ici. */
  const entier = async (sel, ou) => {
    const coupes = await lire((q) => [...document.querySelectorAll(q)].filter((e) => e.offsetParent && (e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > innerWidth)).map((e) => e.textContent), sel);
    verifier(!coupes.length, `${ou} : rien n’est coupé (${coupes.join(' | ')})`);
  };
  await photo('depart');
  verifier(/20 jours d’eau, de quoi creuser un puits/.test(await page.locator('.debuts').innerText()), 'l’eau et de quoi creuser un puits sont dans la liste du départ');
  await entier('.charge :is(b, span, p)', 'la liste du départ');
  // « Voir » replie cette liste : elle couvrirait ce que l'on montre.
  await t.bouton('Royaume', '.outils');
  await o.attendre(600);
  verifier(await lire(() => { const b = [...document.querySelectorAll('.royaume .contenu button')].find((x) => x.offsetParent && x.textContent === 'Voir'); b?.click(); return !!b; }), 'la page Royaume a un bouton « Voir »');
  await o.attendre(900);
  verifier(await lire(() => !document.querySelector('.royaume')?.offsetParent && document.querySelector('.debuts').hidden && !document.querySelector('.pastille-debuts').hidden), '« Voir » : la carte se voit, la liste du départ est repliée');
  await photo('voir-du-royaume');

  // La caravane : son tonnelet, le puits, et remplir.
  await pause(0);
  await t.bouton('Agir', '.outils');
  await poser((e) => ({ ...e, simulation: { ...e.simulation, soif: { ...e.simulation.soif, cruches: { caravane: 5 } } } }));
  await menu({ caravane: true });
  verifier(/Le tonnelet d’eau.*Remplir le tonnelet.*Creuser un puits/.test(await t.crans()), `la caravane (${await t.crans()})`);
  await photo('caravane');
  await t.cran('Détails');
  await photo('caravane-details');
  await fermer();

  // Une petite soif, puis une grave : la jauge, le mot, l'alerte et son bouton. Une lettre se voit en même temps.
  await moi({ besoins: { soif: 0.75 } });
  await pause(1);
  await page.waitForFunction(() => window.jeu.session.recolte.offre?.cle === 'soif:joueur', null, { timeout: 15000 });
  await pause(0);
  await o.attendre(1200);
  verifier(await lire(() => { const l = [...document.querySelectorAll('.barres-vie > span')]; return l.length >= 6 && l.every((x) => x.querySelector('svg')); }), 'toutes les jauges, chacune avec son symbole');
  // Le mot s'efface devant un message ; la goutte, elle, garde sa couleur.
  verifier(await lire(() => (document.querySelector('.ligne-message').hidden ? /Soif/.test(document.querySelector('.vie').innerText) : !document.querySelector('.mot-vie').offsetParent && document.querySelectorAll('.barres-vie > :is(.gene, .mal)').length > 0)), 'la soif se dit');
  await photo('soif');
  if (vue === 'portrait') {
    await page.setViewportSize({ width: 360, height: 740 });
    await o.attendre(700);
    await photo('soif-360');
    await entier('.vie span, .ligne-message.ouvert span, .autres-annonces', 'à 360 px');
    await page.setViewportSize(VUES.portrait);
    await o.attendre(500);
  }
  await taper(o, '.vie');
  await page.locator('.carte-file').getByText('Besoins').click();
  await o.attendre(500);
  await photo('besoins');
  await fermer();
  await menu({ soif: 'joueur' });
  await photo('mon-eau');
  await fermer();
  await poser((e) => ({ ...e, simulation: { ...e.simulation, soif: { ...e.simulation.soif, cruches: { caravane: 0 } } } }));
  await moi({ besoins: { soif: 1 } });
  await pause(1);
  await page.waitForFunction(() => window.jeu.session.recolte.grave?.niveau === 'grave' && /soif/.test(window.jeu.session.recolte.grave.phrase), null, { timeout: 15000 });
  await pause(0);
  await o.attendre(600);
  verifier(await lire(() => !window.jeu.session.recolte.lettre || !!document.querySelector('.annonce-lettre')?.offsetParent), 'la lettre se voit avec la soif grave');
  verifier((await page.locator('.geste-alerte').innerText()) === 'Boire' && /^Toi\s*(Tu as très soif|Faible, tu as soif)$/.test(await page.locator('.alerte-grave').innerText()), `l’alerte grave porte son bouton (${await page.locator('.boite-alerte').innerText()})`);
  await photo('soif-grave');
  const p0 = await lui();
  await autour(p0, 5);
  await photo('signe');
  // Un mur en cours de tracé n'empêche pas de boire.
  await t.main.matiere('Mur');
  await autour({ x: p0.x + 4, y: p0.y + 4 }, 5);
  await t.toucher(await m(p0.x + 2, p0.y + 5));
  await t.toucher(await m(p0.x + 6, p0.y + 5));
  verifier(await lire(() => window.jeu.session.partie.enTrace), 'un tracé attend');
  // En Construire, aucune annonce ne se montre ; « Agir », dans la barre du bas, n'y est pas non plus : on sort par le bouton de gauche.
  await t.main.clic('.outils .revenir');
  await t.bouton('Agir', '.outils');
  await o.attendre(300);
  verifier(await page.locator('.geste-alerte').isVisible(), 'l’alerte et son bouton reviennent aussitôt');
  await taper(o, '.geste-alerte');
  verifier(await lire(() => window.jeu.session.partie.etat.simulation.personnes[0].ordres[0]?.cle === 'd:soif/boire/joueur'), 'il va boire');

  // Il boit : à la rive, puis à son outre.
  await poser((e) => ({ ...e, simulation: { ...e.simulation, soif: { ...e.simulation.soif, cruches: { caravane: 0 } } } }));
  // Six minutes de jeu à peine : on avance à petits pas.
  verifier(await lire(() => {
    const { partie } = window.jeu.session;
    partie.reglerVitesse(1);
    const boit = () => { const a = partie.etat.simulation.personnes[0].activite; return a.genre === 'boire' && a.etape === 'faire' && a.de === 'eau'; };
    for (let i = 0; i < 2000 && !boit(); i++) partie.avancer(0.3);
    partie.reglerVitesse(0);
    return boit();
  }), 'il boit à la rive');
  await pause(0);
  await autour(await lui(), 3);
  await photo('boire-rive');
  await poser((e) => ({ ...e, simulation: { ...e.simulation, soif: { ...e.simulation.soif, outres: { joueur: 3 } }, personnes: e.simulation.personnes.map((p) => ({ ...p, chemin: [], activite: { genre: 'boire', etape: 'faire', de: 'outre', reste: 0.1 } })) } }));
  await o.attendre(300);
  await photo('boire-outre');
  await poser((e) => ({ ...e, simulation: { ...e.simulation, personnes: e.simulation.personnes.map((p) => ({ ...p, ordres: [], besoins: { ...p.besoins, soif: 0.1 }, activite: { genre: 'oisif', etape: 'faire' } })) } }));
  await o.attendre(300);
  await photo('outre-au-cote');

  // Une cruche : on la commande, elle se fait, on la remplit.
  await o.garnir();
  await poser((e) => ({ ...e, simulation: { ...e.simulation, stocks: e.simulation.stocks.map((s, i) => (i ? s : { ...s, contenu: { ...s.contenu, argile: 20 } })) } }));
  await lire(() => window.jeu.session.montrerFile(false));
  await lire(() => { const { session: s } = window.jeu; s.changerOutil('agir'); s.prendreMaison(); });
  const c = await lire(() => { const { caravane: x } = window.jeu.session.partie.etat.simulation; return { x: x.x, y: x.y }; });
  const chez = { x: o.depart.x + (c.x > o.depart.x + 20 ? 10 : 30), y: o.depart.y + (c.y > o.depart.y + 20 ? 10 : 30) };
  await autour(chez, 6);
  await t.toucher(await o.m(chez.x, chez.y));
  await t.bouton('Agir', '.outils');
  await o.passer(1);
  verifier(await o.passer(24 * 14, () => !window.jeu.session.partie.etat.simulation.chantiers.length), 'la maison est faite');
  await pause(0);
  await fermer();
  await menu({ soif: 'joueur' });
  await t.cran('Faire une cruche');
  verifier((await t.etat()).meubles.some((x) => x.type === 'cruche_bols'), 'la cruche est commandée');
  await o.passer(1);
  verifier(await o.passer(24 * 5, () => !window.jeu.session.partie.etat.simulation.chantiers.length), 'la cruche est faite');
  await pause(0);
  const cruche = (await t.etat()).meubles.find((x) => x.type === 'cruche_bols').id;
  await poser((e, id) => ({ ...e, simulation: { ...e.simulation, soif: { ...e.simulation.soif, cruches: { ...e.simulation.soif.cruches, [id]: 3 } } } }), cruche);
  await menu({ meubleId: cruche });
  verifier(/Eau à boire.*Remplir la cruche/.test(await t.crans()), `la cruche (${await t.crans()})`);
  await photo('cruche');
  await t.cran('Remplir la cruche');
  verifier(await o.passer(30, new Function(`return window.jeu.session.partie.etat.simulation.soif.cruches[${JSON.stringify(cruche)}] >= 7`)), 'elle est remplie');

  // Un charbonnier de métier, et une couvreuse : sa spécialité, une leçon, changer de métier.
  await pause(0);
  await poser((e, ou) => {
    const s = e.simulation;
    // Dehors, devant la maison : on voit leurs tabliers.
    const j = { ...s.personnes[0], x: ou.x, y: ou.y + 6, chemin: [], ordres: [], activite: { genre: 'oisif', etape: 'faire' } };
    const { mene: _m, tenue: _t, ...nu } = j;
    const qui = (id, nom, vocation, metiers, dx, heures) => ({ ...nu, id, nom, statut: 'solde', vocation, metiers, heures, x: j.x + dx, y: j.y + 1, ordres: [], chemin: [], porte: {}, besoins: { ...j.besoins, soif: 0.65 }, activite: { genre: 'oisif', etape: 'faire' }, contrat: { salaire: 0, payeJusqua: s.pas, depuis: s.pas, abrite: s.pas } });
    return { ...e, simulation: { ...s, pieces: 400, personnes: [{ ...j, tenue: 'charbonnier' }, qui('aubin', 'Aubin', 'charbonnier', { charbonnier: 1.2 }, 1.5, { charbonnier: 46 }), qui('perrine', 'Perrine', 'couvreur', { couvreur: 1, charpentier: 0.9 }, -1.5, {})] } };
  }, chez);
  await autour(await lui(), 3);
  await photo('tablier');
  await menu({ personneId: 'aubin' });
  verifier(/Son eau.*Son métier/.test(await t.crans()), `l’ouvrier (${await t.crans()})`);
  await photo('ouvrier');
  await t.entrer('Son eau');
  await photo('son-eau');
  await fermer();
  await menu({ personneId: 'aubin' });
  await t.entrer('Son métier');
  verifier(/Spécialiste : charbonnier/.test(await t.crans()), `sa spécialité (${await t.crans()})`);
  await entier('.roulette :is(b, small, span)', 'sa carrière');
  await photo('specialite');
  await t.cran('Leçon de charbonnier');
  verifier((await t.etat()).simulation.lecons?.enCours?.metier === 'charbonnier', 'la leçon est prise');
  await menu({ personneId: 'perrine' });
  verifier(/La renvoyer/.test(await t.crans()), 'on parle d’elle au féminin');
  await photo('ouvriere');
  await t.entrer('Son métier');
  await photo('son-metier');
  await t.entrer('Changer de métier');
  await entier('.tete-crans :is(b, span), .roulette small', 'changer de métier');
  await photo('changer');
  await t.entrer('Tous les métiers');
  await photo('tous');
  await lire(() => window.jeu.session.roulette.viserId('metier-chasseur'));
  await o.attendre(400);
  await photo('grises');
  await t.cran('Cuisinière');
  verifier((await t.etat()).simulation.personnes.find((p) => p.id === 'perrine').vocation === 'cuisinier', 'elle change de métier');
  await menu({ trousse: 'joueur' });
  verifier(/Fabriquer une charrette : Il faut un charron/.test(await t.crans()), 'la charrette dit ce qu’il faut');
  await lire(() => window.jeu.session.roulette.viserId('charrette'));
  await o.attendre(400);
  await photo('charrette');
  await fermer();

  // Un pays sans une goutte d'eau : l'annonce et son bouton, puis le puits qu'il creuse de lui-même, et Annuler.
  await page.goto(`${adresse}#graine=31&allume=soif,metiers`);
  await page.reload();
  await entrer(page, 'Nouveau pays');
  await page.locator('#nom-pays').fill('Sèchelande');
  await page.locator('.entree').filter({ hasText: 'Petit pays' }).click();
  await creerPays(page);
  await t.net();
  await t.bouton('Agir', '.outils');
  await pause(1);
  await o.attendre(2500);
  verifier(await lire(() => window.jeu.session.recolte.offre?.cle !== 'eau_absente'), 'trente jours d’eau et pas encore de toit : la maison d’abord');
  await poser((e) => ({ ...e, simulation: { ...e.simulation, soif: { ...e.simulation.soif, cruches: { caravane: 4 } } } }));
  await page.waitForFunction(() => window.jeu.session.recolte.offre?.cle === 'eau_absente', null, { timeout: 20000 });
  await pause(0);
  await o.attendre(600);
  if (!(await page.locator('.offre-vie').isVisible())) await taper(o, '.autres-annonces');
  await ouvrirMessage(o);
  await photo('sans-eau');
  await lire(() => window.jeu.session.recolte.repondreOffre(false));
  await poser((e) => ({ ...e, simulation: { ...e.simulation, soif: { ...e.simulation.soif, cruches: { caravane: 6 } } } }));
  verifier(await o.passer(30, () => window.jeu.session.partie.etat.exterieurs.some((x) => x.type === 'puits_fortune')), 'il creuse un puits de lui-même');
  await pause(1);
  await page.waitForFunction(() => window.jeu.session.recolte.offre?.cle === 'puits_seul', null, { timeout: 20000 });
  await pause(0);
  await o.attendre(600);
  for (let i = 0; i < 3 && !(await page.locator('.offre-vie').isVisible()); i++) await taper(o, '.autres-annonces');
  await ouvrirMessage(o);
  await photo('puits-seul');
  await page.locator('.offre-vie .principal', { hasText: 'Annuler' }).click();
  await o.attendre(400);
  verifier(!(await t.etat()).exterieurs.some((x) => x.type === 'puits_fortune'), 'Annuler enlève le puits');
  await o.contexte.close();
  console.log(`La soif et les métiers se voient et se commandent (${vue}).`);
}

/** L'alerte du haut s'écarte d'un geste : elle suit le doigt, revient s'il renonce, et ne reparaît qu'au cran suivant. */
async function alertes(vue) {
  const o = await paysNeuf(vue, 'alertes');
  const { page, lire, photo, t } = o;
  /** Des vivres pour tant de jours, et rien d'autre à manger : un panier de légumes fait 0,8 jour. */
  const vivres = (jours) => lire((q) => { const { partie } = window.jeu.session; const e = partie.etat; partie.h = { ...partie.h, present: { ...e, simulation: { ...e.simulation, personnes: e.simulation.personnes.map((p) => ({ ...p, porte: {} })), stocks: e.simulation.stocks.map((s, i) => ({ ...s, contenu: i ? {} : { bois: 30, ...(q && { legumes: q }) } })) } } }; }, jours && (jours + 0.5) / 0.8);
  const dite = () => lire(() => { const b = document.querySelector('.alerte-grave'); return b?.offsetParent ? b.getAttribute('aria-label') ?? b.textContent : ''; });
  const attendre = (debut) => page.waitForFunction((x) => { const b = document.querySelector('.alerte-grave'); const dit = b?.offsetParent ? (b.getAttribute('aria-label') ?? b.textContent).replace(/\s/g, ' ') : ''; return x === null ? !/nourriture|manger/.test(dit) : dit.startsWith(x); }, debut, { timeout: 20000 });
  const boite = () => page.locator('.boite-alerte').boundingBox();
  /** Où est la carte, et ce qui est ouvert : rien de cela ne doit bouger. */
  const autour = () => lire(() => { const { session: s } = window.jeu; return JSON.stringify([s.camera.vue.cx.toFixed(2), s.camera.vue.cy.toFixed(2), s.camera.vue.echelle.toFixed(2), s.outil, s.tiroir, !!document.querySelector('.plein:not([hidden])')]); });
  const ecarter = async (sens = 1) => {
    if (o.ordi) return o.attendre(200).then(() => page.locator('.ecarter-alerte').click()).then(() => o.attendre(500));
    const b = await boite();
    const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
    let suivie = 0;
    await t.glisser([{ x: x - sens * 60, y }, { x: x + sens * 90, y: y + 4 }], async () => { suivie = (await boite()).x - b.x; if (sens > 0) await photo('sous-le-doigt'); });
    verifier(suivie * sens > 40, `l’alerte suit le doigt (${suivie})`);
    await o.attendre(500);
  };
  // Couché, la liste des débuts cache les annonces : on la replie, comme un joueur.
  if (await page.locator('.invite.debuts > .fermer').isVisible()) await taper(o, '.invite.debuts > .fermer');
  await vivres(5);
  await attendre('Il reste 5 jours');
  await photo('cinq-jours');
  const avant = await autour();
  if (!o.ordi) {
    const b = await boite();
    await t.glisser([{ x: b.x + 80, y: b.y + 20 }, { x: b.x + 112, y: b.y + 21 }, { x: b.x + 100, y: b.y + 21 }]);
    await o.attendre(300);
    verifier(/5\sjours/.test(await dite()) && Math.abs((await boite()).x - b.x) < 1, 'renoncer la remet à sa place');
  }
  await ecarter();
  await attendre(null);
  verifier((await autour()) === avant, `ni la carte ni « Voir » n’ont bougé (${avant}, ${await autour()})`);
  await photo('ecartee');
  verifier(!(await page.locator('.trace-alerte').isVisible()), 'pas grave : aucune trace');
  // Toujours dans Royaume, Aujourd'hui.
  await t.bouton('Royaume', '.outils');
  verifier(/Il reste 5\sjours de nourriture/.test(await page.locator('.royaume .contenu').innerText()), 'elle se lit toujours dans Aujourd’hui');
  await page.locator('.royaume .retour').click();
  await vivres(4);
  await o.attendre(2500);
  verifier(!/nourriture/.test(await dite()), `un jour de moins ne la ramène pas (${await dite()})`);
  await vivres(3);
  await attendre('Il reste 3 jours');
  // Grave : elle s'écarte aussi, mais laisse sa trace.
  await vivres(1);
  await attendre('Il reste 1 jour');
  verifier(/^1 jour de vivres\s*Il en faut vite$/.test(await page.locator('.alerte-grave').innerText()), 'grave : deux lignes courtes');
  if (o.ordi) { await page.keyboard.press('Escape'); await o.attendre(500); } else await ecarter(-1);
  await attendre(null);
  verifier(await page.locator('.trace-alerte').isVisible(), 'grave : sa trace reste');
  await photo('trace');
  await taper(o, '.trace-alerte');
  await attendre('Il reste 1 jour');
  verifier(!(await page.locator('.trace-alerte').isVisible()), 'la trace la remontre');
  await ecarter(-1);
  await attendre(null);
  await vivres(0);
  await attendre('Il n’y a plus rien');
  // Un seul panneau à la fois, et les annonces repliées à côté, jamais dessous.
  if (vue === 'portrait') await page.setViewportSize({ width: 360, height: 740 });
  await o.attendre(500);
  const panneaux = () => lire(() => {
    const vus = (l) => l.flatMap((x) => [...document.querySelectorAll(x)]).filter((e) => e.getClientRects().length && getComputedStyle(e).visibility === 'visible' && +getComputedStyle(e).opacity > 0.05);
    const ouverts = vus(['.roulette', '.carte-file']);
    const annonces = vus(['.ligne-message', '.sous-message > *', '.messages-vie > *', '.annonces > .bulle.visible']);
    return { ouverts: ouverts.map((e) => e.className.split(' ')[0]), trace: annonces.some((e) => e.matches('.trace-alerte')), dessous: ouverts.flatMap((e) => { const a = e.getBoundingClientRect(); return annonces.filter((x) => { const b = x.getBoundingClientRect(); return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom; }).map((x) => x.className); }) };
  });
  await taper(o, '.vie');
  await o.attendre(700);
  let p = await panneaux();
  verifier(p.ouverts.join() === 'carte-file' && p.trace && !p.dessous.length, `« Ce que je fais », et les annonces repliées (${JSON.stringify(p)})`);
  await photo('ce-que-je-fais');
  for (const part of [0.2, 0.5, 0.8]) {
    await lire((x) => { const { session: s } = window.jeu; const q = s.promeneur.ou(); s.recolte.derouler({ caravane: true }, q, { x: innerWidth * x, y: innerHeight * 0.3 }, false); }, part);
    await o.attendre(500);
    p = await panneaux();
    verifier(p.ouverts.join() === 'roulette' && !p.dessous.length, `le petit menu seul (${part}, ${JSON.stringify(p)})`);
  }
  await photo('petit-menu');
  if (p.trace) await taper(o, '.trace-alerte'); else await lire(() => window.jeu.session.roulette.fermer());
  await attendre('Il n’y a plus rien');
  verifier(!(await panneaux()).ouverts.length, 'la pastille referme le panneau et remontre l’alerte');
  await o.contexte.close();
  console.log(`Une alerte s’écarte, et revient au cran suivant (${vue}).`);
}

/** Toutes les alertes graves, une à une : deux lignes jamais coupées, un bouton qui fait ce qu'il dit, la phrase entière d'un toucher ; seules, avec une lettre, avec d'autres messages. */
async function alertesGraves(vue) {
  const o = await paysNeuf(vue, 'graves');
  const { page, lire, photo, t } = o;
  const phrase = 'L’hiver arrive dans 2 jours et ta maison n’a pas encore de toit : il manque 12 bottes de paille et 30 bûches. Fauche des herbes hautes.';
  const TOUTES = [
    ['nourriture', 'Rien à manger', 'Cherche des vivres'], ['nourriture', 'Fin des vivres', 'Moins d’un jour'], ['nourriture', '1 jour de vivres', 'Il en faut vite'], ['provisions', 'Peu de vivres', '9 / 27 jours'], ['bois', 'Peu de bois', '3 / 20 bûches'],
    ['toit', 'Pas de toit', 'Hiver dans 2 jours'], ['toit', 'Pas de porte', 'C’est l’hiver'], ['toit', 'Toit pas fini', '12 / 24 paille'], ['feu', 'Feu pas fini', 'Mets-le en priorité'], ['feu', 'Feu pas fini', 'Encore 12 jours'],
    ['feu', 'Pas de feu', 'Hiver dans 12 jours', 'Poser un foyer'], ['travail:b:1', 'Le feu s’éteint', 'Plus de bois'], ['travail:b:1', 'Le feu est éteint', 'Bois hors d’atteinte'], ['gel:1', 'Moissonne vite', 'Gel dans 2 jours'],
    ['sante:1', 'Guillaume', 'À bout, il a froid', 'Poser un foyer'], ['sante:1', 'Marguerite', 'Faible, elle a sommeil'], ['soif:1', 'Colin', 'Il a très soif', 'Boire'], ['soif:joueur', 'Toi', 'Soif, pas d’eau', 'Creuser un puits de fortune'],
    ['loin:joueur', 'Toi', 'Faim, loin de tout', 'Rentrer'], ['enferme:1', 'Colin', 'Enfermé, sans porte'], ['plainte:1', 'Guillaume', 'Part demain : paie-le'], ['plainte:1', 'Marguerite', 'Part demain : elle a froid'],
    ['famille_part:1', 'Les Charpentier', 'Partent dans 2 jours'], ['pret:1', 'Dette : 120 pièces', 'À rendre demain'], ['pret:1', 'Dette : 1 200 pièces', 'À rendre avant 18 h'], ['travail:u:1'],
  ];
  if (await page.locator('.invite.debuts > .fermer').isVisible()) await taper(o, '.invite.debuts > .fermer');
  await lire(() => { const { session: s } = window.jeu; s.partie.reglerVitesse(0); s.changerOutil('agir'); });
  /** Montre cette alerte-là, sans que le jeu la relise, et dit ce qui ne va pas à l'écran. */
  const montrer = (alerte, plus = {}) => lire(async ([[id, titre, etat, bouton], x, longue]) => {
    const { session: s } = window.jeu;
    const r = s.recolte;
    r.attente = 1e9;
    [r.offre, r.tard, r.lettre] = [null, null, x.lettre ? 'essai' : null];
    r.visiteur = x.visiteur ? { personneId: 'essai', texte: 'Le marchand est là', ou: { x: 1, y: 1 } } : null;
    r.grave = { id, niveau: 'grave', phrase: longue, ou: { x: 100, y: 100 }, ...(titre && { court: { titre, etat } }), ...(bouton === 'Poser un foyer' && { poser: { type: 'foyer', nom: bouton } }), ...(bouton && bouton !== 'Poser un foyer' && { remede: { genre: { Boire: 'boire', Rentrer: 'rentrer' }[bouton] ?? 'puits', nom: bouton } }) };
    s.version++;
    await new Promise((f) => requestAnimationFrame(() => requestAnimationFrame(f)));
    const fautes = [];
    const vu = (q) => { const e = document.querySelector(q); return e?.offsetParent ? e : null; };
    const boite = (e) => e.getBoundingClientRect();
    const [texte, geste, pile, jauges] = ['.alerte-grave', '.geste-alerte', '.pile-message', '.vie'].map(vu);
    if (!texte || !geste) return ['pas d’alerte'];
    if (texte.getAttribute('aria-label')?.replace(/\s/g, ' ') !== longue) fautes.push('la voix ne dit pas la phrase entière');
    if (geste.textContent !== (bouton ? bouton.split(' ')[0] : 'Voir') || !geste.getAttribute('aria-label')) fautes.push(`bouton « ${geste.textContent} »`);
    if (titre) {
      const lignes = [...texte.querySelectorAll('span > *')];
      if (lignes.map((e) => e.textContent).join('/') !== `${titre}/${etat}`) fautes.push(`dit « ${texte.innerText} »`);
      if (Math.round(boite(vu('.ligne-message')).height) !== 38) fautes.push(`haute de ${boite(vu('.ligne-message')).height}`);
    }
    for (const e of texte.querySelectorAll('span, b, em')) if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth || e.scrollHeight > e.clientHeight + 2 && e.clientHeight) fautes.push(`« ${e.textContent} » est coupé`);
    for (const e of [texte, geste, vu('.reduire-alerte'), vu('.annonce-lettre'), vu('.autres-annonces')].filter(Boolean)) {
      const sous = getComputedStyle(e, '::before');
      const [l, h] = [Math.max(boite(e).width, parseFloat(sous.width) || 0), Math.max(boite(e).height, parseFloat(sous.height) || 0)];
      if (l < 43.5 || h < 43.5) fautes.push(`« ${e.textContent} » : ${l.toFixed(0)} × ${h.toFixed(0)} px`);
      if (boite(e).right > innerWidth || boite(e).left < 0) fautes.push(`« ${e.textContent} » dépasse`);
    }
    if (x.lettre && !vu('.annonce-lettre')) fautes.push('la lettre se cache');
    if (x.visiteur && vu('.autres-annonces')?.textContent !== '1/2') fautes.push('« 1/2 » manque');
    // Rien ne se couvre. Le tiroir des réserves, debout, passe exprès par-dessus.
    const morceaux = [jauges, vu('.pastille-debuts'), vu('.ligne-message'), vu('.annonce-lettre'), vu('.invite.debuts'), innerWidth > innerHeight ? vu('.tiroir-res') : null].filter((e) => e && !(vu('.tiroir-res') && e.matches('.vie, .pastille-debuts')) && !(vu('.invite.debuts') && e.matches('.pastille-debuts')));
    if (!pile.classList.contains('ouvert')) morceaux.forEach((e, i) => morceaux.slice(i + 1).forEach((f) => { const [a, b] = [boite(e), boite(f)]; if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) fautes.push(`${e.className} sur ${f.className}`); }));
    return fautes;
  }, [alerte, plus, phrase]);
  const tailles = o.ordi ? [[1366, 768]] : vue === 'paysage' ? [[780, 360]] : [[360, 780], [320, 640]];
  for (const [width, height] of tailles) {
    await page.setViewportSize({ width, height });
    await o.attendre(600);
    for (const plus of [{}, { lettre: 1 }, { visiteur: 1 }, { lettre: 1, visiteur: 1 }]) for (const a of TOUTES) {
      const fautes = await montrer(a, plus);
      verifier(!fautes.length, `à ${width} px, ${a.join(' / ')} ${JSON.stringify(plus)} : ${fautes.join(' ; ')}`);
      // À 360 px, le tableau du créateur tient à côté des petites barres.
      if (width === 360 && a[1]) verifier(await lire(() => !document.querySelector('.pile-message').classList.contains('dessous')), `${a[1]} tient à côté des petites barres`);
    }
    const cas = TOUTES.find((a) => a[1] === 'Les Charpentier');
    await montrer(cas, { lettre: 1 });
    await photo(`alerte-et-lettre-${width}`);
    // La phrase entière, puis Réduire.
    await taper(o, '.alerte-grave');
    verifier((await page.locator('.alerte-grave').innerText()).replace(/\s/g, ' ') === phrase && await page.locator('.reduire-alerte').isVisible(), 'le texte ouvre la phrase entière');
    await photo(`ouverte-${width}`);
    await taper(o, '.reduire-alerte');
    verifier(/^Les Charpentier/.test(await page.locator('.alerte-grave').innerText()) && !(await page.locator('.reduire-alerte').isVisible()), '« Réduire » la referme');
    // « 1/2 » passe au suivant, et y revient.
    await montrer(cas, { visiteur: 1 });
    await taper(o, '.autres-annonces');
    verifier(await page.locator('.annonce-visiteur').isVisible() && !(await page.locator('.alerte-grave').isVisible()), '« 1/2 » passe au suivant');
    await taper(o, '.autres-annonces');
    verifier(await page.locator('.geste-alerte').isVisible(), 'et revient à l’alerte');
    // Les réserves ouvertes : couché, l'alerte est à côté, entière.
    if (width > height) {
      await taper(o, '.bande-res');
      const fautes = await montrer(cas, { lettre: 1 });
      verifier(!fautes.length && await page.locator('.tiroir-res').isVisible(), `les réserves ouvertes : ${fautes.join(' ; ')}`);
      await photo(`reserves-${width}`);
      await taper(o, '.bande-res');
    }
    // Le panneau « Débuts » ne la cache pas.
    await taper(o, '.pastille-debuts');
    verifier(await page.locator('.invite.debuts').isVisible(), 'le panneau « Débuts » est ouvert');
    const fautes = await montrer(cas, { lettre: 1 });
    verifier(!fautes.length, `« Débuts » ouvert, à ${width} px : ${fautes.join(' ; ')}`);
    await photo(`debuts-${width}`);
    await taper(o, '.invite.debuts > .fermer');
  }
  // Chaque geste, d'un seul toucher, dans la vraie partie.
  const geste = async (nom) => { await montrer(TOUTES.find((a) => a[3] === nom)); await taper(o, '.geste-alerte'); };
  await geste('Rentrer');
  verifier(await lire(() => window.jeu.session.partie.etat.simulation.personnes[0].ordres.some((x) => x.genre === 'manger')), 'Rentrer : il va manger');
  await geste('Creuser un puits de fortune');
  verifier(await lire(() => window.jeu.session.partie.etat.exterieurs.some((x) => x.type === 'puits_fortune')), 'Creuser : le puits est commandé');
  await montrer(['nourriture', 'Rien à manger', 'Cherche des vivres']);
  await taper(o, '.geste-alerte');
  await o.attendre(1200);
  verifier(await lire(() => { const { cx, cy } = window.jeu.session.camera.vue; return Math.hypot(cx - 100, cy - 100) < 40; }), 'Voir : la carte y va');
  await geste('Poser un foyer');
  verifier((await lire(() => window.jeu.session.main?.type)) === 'foyer' && !(await page.locator('.alerte-grave').isVisible()), 'Poser : le foyer est en main, et l’alerte laisse la place');
  await o.contexte.close();
  console.log(`Chaque alerte grave tient en deux lignes, et son bouton agit (${vue}).`);
}

/** La bulle des boutons du bas, puis l'on passe d'une page à l'autre en glissant, ou avec les flèches. On part de « Mon rang » et l'on y revient. */
async function tournerLesPages(o) {
  const { page, lire, t } = o;
  const royaume = page.locator('.royaume');
  // « Aujourd'hui », seule de sa rubrique, n'a pas de nom en haut.
  const ouvert = async () => ((await royaume.locator('.nom-page-r').count()) ? (await royaume.locator('.nom-page-r').innerText()).trim() : 'Aujourd’hui');
  const { width: l, height: h } = page.viewportSize();
  const bas = royaume.locator('.onglets button', { hasText: 'Domaine' });
  const toucher = async (b) => { await (o.ordi ? b.click() : b.tap()); await o.attendre(300); };
  // Ouverte par le nom de la page, aucun bouton du bas n'est marqué : c'est celui de la rubrique où l'on est.
  const bulle = () => lire(() => {
    const [b, z, p] = ['.bulle-r', '.royaume .onglets [aria-expanded="true"]', '.pointe-bulle'].map((x) => (document.querySelector(x) ?? document.querySelector('.royaume .onglets [aria-pressed="true"]')).getBoundingClientRect());
    return { gauche: b.left, droite: b.right, haut: b.top, bas: b.bottom, large: b.width, z: { gauche: z.left, haut: z.top, x: z.left + z.width / 2, y: z.top + z.height / 2 }, p: { x: p.left + p.width / 2, y: p.top + p.height / 2 }, lignes: [...document.querySelectorAll('.bulle-r button')].map((x) => [x.innerText.trim(), Math.round(x.getBoundingClientRect().height)]) };
  });
  await toucher(bas);
  const b = await bulle();
  verifier(b.lignes.map((x) => x[0]).join() === 'Réserves,Équipement,Bêtes,Chasse,Maisons,Lieux' && b.lignes.every((x) => x[1] >= 44) && b.large >= 136, `la bulle de Domaine (${JSON.stringify(b)})`);
  verifier(b.gauche >= 0 && b.droite <= l && b.haut >= 0 && b.bas <= h, 'la bulle tient dans l’écran');
  // Sur ordinateur, les rubriques sont en haut du panneau : la bulle s'ouvre dessous.
  verifier(o.ordi ? b.haut >= b.z.haut + 44 && Math.abs(b.p.x - b.z.x) < 2 : l < h ? b.bas <= b.z.haut && Math.abs(b.p.x - b.z.x) < 2 : b.droite <= b.z.gauche && Math.abs(b.p.y - b.z.y) < 2, `elle est contre son bouton, sa pointe vers lui (${JSON.stringify(b)})`);
  await o.photo('bulle');
  verifier((await ouvert()) === 'Rang', 'rien ne change tant qu’on n’a pas choisi');
  await toucher(royaume.locator('.onglets button', { hasText: 'Gens' }));
  verifier((await bulle()).lignes[0][0] === 'Mes gens', 'un autre bouton passe à sa bulle');
  // Toucher à côté, même sur un bouton de la page : elle se referme, et rien d'autre.
  const c = await royaume.locator('.contenu').boundingBox();
  await t.toucher({ x: c.x + 20, y: c.y + c.height * 0.4 });
  await o.attendre(300);
  verifier(!(await page.locator('.bulle-r').isVisible()) && (await ouvert()) === 'Rang', 'toucher à côté la referme');
  await toucher(royaume.locator('.nom-page-r'));
  verifier((await bulle()).lignes.map((x) => x[0]).join() === 'Rang,Niveaux,Réputation,Chronique,Vassaux', 'le nom de la page ouvre la même bulle');
  await page.keyboard.press('Escape');
  await o.attendre(200);
  verifier(!(await page.locator('.bulle-r').isVisible()) && (await royaume.isVisible()), 'Échap ne ferme que la bulle');
  // Le bouton de la rubrique où l'on est : il referme la bulle ouverte ; sans bulle, il ramène à la carte, en Agir.
  const ici = royaume.locator('.onglets button', { hasText: 'Mon rang' });
  await toucher(royaume.locator('.nom-page-r'));
  await toucher(ici);
  verifier(!(await page.locator('.bulle-r').isVisible()) && (await ouvert()) === 'Rang', 'il referme d’abord la bulle');
  await toucher(ici);
  verifier(!(await royaume.isVisible()) && (await lire(() => window.jeu.session.outil)) === 'agir', 'retouché, il ferme Royaume et l’on est en Agir');
  await lire(() => window.jeu.session.ouvrirRoyaume('Mon rang'));
  await o.attendre(500);
  if (o.ordi) {
    for (const [touche, attendu] of [['ArrowLeft', 'Aujourd’hui'], ['ArrowLeft', 'Aujourd’hui'], ['ArrowRight', 'Rang'], ['ArrowRight', 'Niveaux'], ['ArrowRight', 'Réputation'], ['ArrowRight', 'Chronique'], ['ArrowRight', 'Mes gens'], ['ArrowLeft', 'Chronique'], ['ArrowLeft', 'Réputation'], ['ArrowLeft', 'Niveaux'], ['ArrowLeft', 'Rang']]) {
      await page.keyboard.press(touche);
      await o.attendre(350);
      verifier((await ouvert()) === attendu, `${touche} : ${attendu} (${await ouvert()})`);
    }
    return;
  }
  const y = h * 0.45;
  const [gauche, droite] = [{ x: l * 0.2, y }, { x: l * 0.65, y: y + 5 }];
  const hauteur = () => lire(() => Math.round(document.querySelector('.royaume .contenu').scrollTop));
  // Le doigt encore posé, la page l'a suivi.
  const decale = () => lire(() => new DOMMatrix(getComputedStyle(document.querySelector('.royaume .contenu > *')).transform).e);
  let suivi = 0;
  // Trop de moments sans image, et le geste peut se perdre : une machine chargée a droit à plusieurs essais.
  const tourner = async (a, b, attendu) => { for (let k = 0; k < 4 && (await ouvert()) !== attendu; k++) await t.glisser([a, b], async () => { suivi = await decale(); }); await o.attendre(300); verifier((await ouvert()) === attendu, `glisser mène à ${attendu} (${await ouvert()})`); };
  // Repliée, une page tient presque dans l'écran : on l'allonge, pour qu'elle ait de quoi défiler.
  const longue = await page.addStyleTag({ content: '.royaume .contenu > * { min-height: 160vh; }' });
  await t.glisser([{ x: l / 2, y: h * 0.6 }, { x: l / 2 + 12, y: h * 0.3 }]);
  await o.attendre(500);
  const la = await hauteur();
  verifier((await ouvert()) === 'Rang' && la > 20, `de bas en haut, la page défile et reste la même (${await ouvert()}, ${la})`);
  await tourner(droite, gauche, 'Niveaux');
  await tourner(gauche, droite, 'Rang');
  verifier(Math.abs((await hauteur()) - la) < 2, `chaque page garde sa hauteur (${la}, ${await hauteur()})`);
  await tourner(droite, gauche, 'Niveaux');
  verifier(suivi < -40, `la page suit le doigt (${suivi})`);
  verifier(/Journalier/.test(await royaume.locator('.contenu').innerText()), 'et montre l’échelle');
  // Les écrans des familles se tournent comme les autres.
  await tourner(droite, gauche, 'Réputation');
  await tourner(droite, gauche, 'Chronique');
  verifier(/Tu arrives/.test(await royaume.locator('.contenu').innerText()), 'et montre la chronique');
  // Après la dernière page de « Mon rang », la première de « Gens » ; et l'on revient.
  await tourner(droite, gauche, 'Mes gens');
  verifier((await royaume.locator('.onglets [aria-pressed="true"]').innerText()).trim() === 'Gens', 'le bouton du bas suit');
  await tourner(gauche, droite, 'Chronique');
  await t.glisser([{ x: 10, y }, { x: l * 0.6, y }]);
  verifier((await ouvert()) === 'Chronique', 'le bord de l’écran reste au geste « retour »');
  await tourner(gauche, droite, 'Réputation');
  await tourner(gauche, droite, 'Niveaux');
  await tourner(gauche, droite, 'Rang');
  await tourner(gauche, droite, 'Aujourd’hui');
  await t.glisser([gauche, droite]);
  await o.attendre(300);
  verifier((await ouvert()) === 'Aujourd’hui' && (await decale()) === 0, 'avant la première page, elle bute et revient');
  await tourner(droite, gauche, 'Rang');
  verifier((await royaume.locator('.contenu > *').count()) === 1, 'l’ancien écran est parti');
  await longue.evaluate((e) => e.remove());
  await lire(() => { document.querySelector('.royaume .contenu').scrollTop = 0; });
  // Le jeu écarte exprès un toucher qui suit un glissé de moins de 350 ms : une machine rapide y arrive, pas un doigt.
  await o.attendre(400);
}

/** La page Royaume en cinq rubriques : le rang, l'avoir, l'échelle, la lettre du seigneur, la fête, et ce qui reste gris (`#allume=niveaux,metiers`). */
async function rangs(vue) {
  const o = await paysNeuf(vue, 'rangs');
  const { page, lire, photo, t } = o;
  const royaume = page.locator('.royaume');
  const texte = async () => (await royaume.innerText()).replace(/[\s\u00a0\u202f]+/g, ' ');
  const aller = async (ecran) => { await lire((x) => { const { session: s } = window.jeu; if (document.querySelector('.royaume:not([hidden])')) document.querySelector('.royaume .retour').click(); s.ouvrirRoyaume(x); }, ecran); await o.attendre(500); };
  const cle = async (x) => { await toucherCle(o, x); await o.attendre(300); };
  const richesse = () => lire(() => window.jeu.session.partie.etat.simulation.richesse);
  /** Rien ne dépasse de l'écran, aucun mot n'est coupé. */
  const sansDebord = async (ou) => { const l = await royaume.evaluate((e) => { const c = e.querySelector('.contenu'); return [...c.querySelectorAll('.std-r *')].filter((x) => { const b = x.getBoundingClientRect(); return b.width && !x.closest('.voix-r') && !x.closest('svg') && (b.right > c.getBoundingClientRect().right + 1 || (x.matches('small, b, em, .geste-r') && x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== 'inline')); }).map((x) => x.textContent.slice(0, 40)); }); verifier(!l.length, `${ou} : rien ne dépasse (${l})`); };
  /** Juste assez de pièces pour valoir tant, puis une heure de jeu : l'avoir se lit sur la page. */
  const valoir = async (avoir) => {
    await aller('Mon rang');
    const la = Number((await royaume.locator('h2', { hasText: 'Ton avoir' }).innerText()).replace(/\D/g, ''));
    await lire((d) => { const { partie } = window.jeu.session; const e = partie.etat; partie.vivre({ ...e, simulation: { ...e.simulation, pieces: e.simulation.pieces + d } }); }, avoir + 20 - la);
    const pas = await lire(() => window.jeu.session.partie.etat.simulation.pas);
    await o.passer(2, `() => window.jeu.session.partie.etat.simulation.pas >= ${pas + 61}`);
    await aller('Mon rang');
  };
  await t.bouton('Royaume', '.outils');
  verifier((await royaume.locator('.onglets button').allInnerTexts()).map((x) => x.trim()).join() === 'Aujourd’hui,Mon rang,Gens,Domaine,Argent', 'cinq rubriques');
  await photo('aujourdhui');
  await versPage(o, 'Mon rang', 'Rang');
  verifier(/Quêteux Gens de peu, niveau 1 sur 30 1 Quêteux 2 Vagabond[\s\S]*Encore [\d ]+ pièces pour être Vagabond Ton avoir : [\d ]+ pièces/.test(await texte()), `un pays neuf (${await texte()})`);
  await photo('neuf');
  await sansDebord('Rang');
  await tournerLesPages(o);
  // Chaque case de l'avoir s'ouvre dessous, une seule à la fois, et ses lignes font son total.
  for (const f of ['maisons', 'meubles', 'terres', 'betes', 'reserves']) {
    await cle(f);
    const [total, lignes] = await royaume.evaluate((e, id) => { const n = (x) => Number(x.textContent.replace('−', '-').replace(/[^\d-]/g, '')); return [n(e.querySelector(`[data-cle="${id}"] b`)), [...e.querySelectorAll('.avoir-r .detail-std .vaut-r')].map(n)]; }, f);
    verifier(lignes.length && lignes.reduce((a, x) => a + x, 0) === total && (await royaume.locator('.avoir-r .detail-std').count()) === 1, `${f} : ses lignes font ${total} (${lignes})`);
    await sansDebord(`l’avoir, ${f}`);
    await photo(`avoir-${f}`);
  }
  await cle('terres');
  verifier(/Terre du départ 1 600 m²/.test(await texte()), 'la terre du départ');
  await cle('rangee/ensuite');
  verifier(/Tu peux déjà les poser/.test(await texte()), 'ce que le niveau d’après ouvre');
  await photo('a-poser');
  // L'escalier mène à la page Niveaux.
  await cle('rang/niveaux');
  verifier(/^Niveaux/.test((await royaume.locator('.nom-page-r').innerText()).trim()), 'l’escalier ouvre Niveaux');
  verifier(/Journalier[\s\S]*Quêteux/.test(await texte()) && !/Manouvrier/.test(await texte()), 'trois niveaux au-dessus, pas plus');
  await photo('echelle');
  for (const [ecran, attendu] of [['Gens', /Mes gens/], ['Métiers', /Plus tard[\s\S]*Attend/], ['Réserves', /Tout montrer/], ['Équipement', /Équipement[\s\S]*Tous en bon état[\s\S]*Pêche/], ['Bêtes', /Bêtes[\s\S]*Au piquet/], ['Logements', /Maisons :[\s\S]*Lieux communs/], ['Commerce', /Le marchand est (là|en route)/]]) {
    await aller(ecran);
    // Les métiers à venir sont dans une rangée repliée.
    if (ecran === 'Métiers') await cle('rangee/besoin/Plus tard');
    verifier(attendu.test(await texte()), `${ecran} (${await texte()})`);
    await photo(ecran.normalize('NFD').replace(/[^a-z]/gi, '').toLowerCase());
  }
  await valoir(9150);
  verifier((await richesse()).niveau === 4 && /Journalier Gens de peu, niveau 4 sur 30/.test(await texte()), `niveau 4 (${await texte()})`);
  await cle('rangee/a-faire');
  verifier(/Tu es devenu Journalier Offre-toi un bon repas Fêter \d+ \S+/.test(await texte()), `la fête attend dans « À faire » (${await texte()})`);
  await photo('niveau-4');
  await cle('rang/fete');
  verifier(!(await richesse()).fetes?.length && /Tu t’offres un bon repas/.test(await texte()), `seul : un bon repas (${await texte()})`);
  await photo('bon-repas');
  await valoir(8000);
  await cle('rangee/a-faire');
  verifier(/Ta fortune baisse Tu descends d’un niveau dans \d+ jours[\s\S]*Il te manque [\d ]+ pièces? pour le rester/.test(await texte()), `sous le seuil (${await texte()})`);
  await photo('sous-le-seuil');
  await aller();
  verifier(await royaume.locator('[data-cle="richesse/sous_le_seuil"]').isVisible(), 'l’alerte a son bouton');
  await valoir(14000);
  const proposer = async () => { await lire(() => { const { partie } = window.jeu.session; const e = partie.etat; const s = e.simulation; const { refus: _r, ...richesse } = s.richesse; partie.vivre({ ...e, simulation: { ...s, richesse, lettres: [...s.lettres.filter((l) => l.genre !== 'rang'), { id: `lettre-essai-${s.pas}`, genre: 'rang', surface: 0, rang: richesse.rang + 1, recue: s.pas }] } }); }); await aller('Mon rang'); };
  await proposer();
  await cle('rangee/a-faire');
  await photo('rang-propose');
  await sansDebord('un rang proposé');
  await cle('rang/lettre');
  verifier(/Un rang pour toi : Paysans libres/.test(await page.locator('.parchemin').innerText()), 'la lettre du seigneur');
  await photo('lettre');
  await page.keyboard.press('Escape');
  await o.attendre(300);
  await cle('rang/plat-r');
  verifier((await richesse()).refus?.rang === 2 && /Il te le proposera dans 48 jours/.test(await texte()), `plus tard : dans un an (${await texte()})`);
  await photo('rang-refuse');
  await proposer();
  await cle('rangee/a-faire');
  await cle('rang/principal');
  verifier((await richesse()).rang === 2 && /Métayer Paysans libres, niveau 6 sur 30/.test(await texte()), `accepté (${await texte()})`);
  await photo('rang-accepte');
  await o.contexte.close();
  console.log(`Le rang, l’avoir et les cinq rubriques (${vue}).`);
}

/** Les étages de la mine et les fours : entrer, creuser un puits, descendre, exploiter, remonter, fondre, faire effondrer. */
async function etages(vue) {
  const o = await paysNeuf(vue, 'etages');
  const { page, t, m, lire, attendre, photo, autour, depart: d } = o;
  const vu = () => lire(() => { const { etages: r } = window.jeu.session; const e = document.querySelector('.etages'); return { n: r.n, colonne: !!e && !e.hidden && e.getClientRects().length > 0, moteur: window.jeu.moteur.etageMontre, niveaux: [...(e?.querySelectorAll('.niveau') ?? [])].map((b) => b.textContent), lui: e?.querySelector('.niveau.lui')?.textContent ?? null }; });
  const pastille = async (n) => { const b = await page.locator('.etages .niveau', { hasText: new RegExp(`^${n}$`) }).boundingBox(); verifier(b.width >= 43.5 && b.height >= 43.5, `la pastille ${n} se touche (${JSON.stringify(b)})`); await t.toucher({ x: b.x + b.width / 2, y: b.y + b.height / 2 }); await attendre(500); };
  /** La colonne ne couvre ni la petite carte, ni une annonce, ni une barre. */
  const libre = async (ou) => {
    const gene = await lire(() => {
      const a = document.querySelector('.etages').getBoundingClientRect();
      const res = a.left < 0 || a.top < 0 || a.right > innerWidth || a.bottom > innerHeight ? ['écran'] : [];
      for (const s of ['.petite-carte', '.outils', '.haut > *', '.vie', '.ligne-message', '.sous-message > *', '.moi', '.bulle.visible', '.messages-vie > *', '.fluidite']) for (const e of document.querySelectorAll(s)) { const b = e.getBoundingClientRect(); if (b.width && getComputedStyle(e).visibility !== 'hidden' && !e.classList.contains('espace') && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) res.push(s); }
      return res;
    });
    verifier(!gene.length, `la colonne ne masque rien, ${ou} (${gene})`);
  };
  const retoucher = (f, x) => lire(([code, a]) => { const { partie } = window.jeu.session; partie.h = { ...partie.h, present: new Function('e', 'a', code)(partie.etat, a) }; }, [f, x]);
  /** Un travail fait tout de suite : personne n'a faim ni sommeil pendant l'essai. */
  const reposer = () => retoucher('return { ...e, simulation: { ...e.simulation, personnes: e.simulation.personnes.map((p) => ({ ...p, metiers: { ...p.metiers, mineur: 1, fondeur: 1 }, besoins: { ...p.besoins, faim: 0, sommeil: 0, froid: 0, repos: 0 } })) } }');
  const jusqua = async (h, fini) => { for (let k = 0; k < h; k += 6) { await reposer(); if (await o.passer(6, fini)) return true; } return false; };
  await o.garnir();
  await retoucher(`const [s, ...reste] = e.simulation.stocks; return { ...e, simulation: { ...e.simulation, pieces: 1e6, stocks: [{ ...s, contenu: { ...s.contenu, planches: 60, argile: 80, outils: 6, minerai_fer: 24, charbon_bois: 1 } }, ...reste] } };`);
  await lire(() => { const { session: s } = window.jeu; s.changerOutil('agir'); });

  // Au pied d'une montagne, et assez de roche derrière pour six mètres de galerie.
  const mine = await lire((q) => {
    const { session: s } = window.jeu; const { partie } = s;
    const roches = [];
    for (let r = 10; r < 150 && roches.length < 30; r += 3) for (let k = 0; k < 48; k++) {
      const p = { x: q.x + 20 + Math.cos((k * Math.PI) / 24) * r, y: q.y + 20 + Math.sin((k * Math.PI) / 24) * r };
      s.recolte.choisir({ roche: p }, p);
      if (s.recolte.lire()?.lignes.some((l) => l.id === 'roche-galerie' && l.sorte === 'proposee')) roches.push(p);
    }
    for (const p of roches) {
      const avant = partie.etat;
      const l = Math.hypot(p.x - q.x - 20, p.y - q.y - 20); const [ux, uy] = [(p.x - q.x - 20) / l, (p.y - q.y - 20) / l];
      s.changerOutil('terrain'); s.pinceau.choisirTravail('agrandir'); s.pinceau.largeur = 7;
      s.pinceau.commencer(); s.pinceau.passer(partie.etat, { x: q.x + 20, y: q.y + 20 }, p); s.pinceau.finirTrait(true); s.pinceau.suivre(partie.etat); s.validerPinceau(); s.repondreAchat(true);
      s.prendreTerre('galerie');
      for (let k = -14; k <= 6; k++) {
        const [a, b] = [{ x: p.x + ux * k, y: p.y + uy * k }, { x: p.x + ux * (k + 9), y: p.y + uy * (k + 9) }];
        s.pinceau.vider(); s.pinceau.commencer(); s.pinceau.passer(partie.etat, a, b); s.pinceau.finirTrait(true); s.pinceau.suivre(partie.etat);
        if (s.pinceau.apercu.possible && s.pinceau.apercu.acceptees.length >= 7) return { a, b, cases: s.pinceau.apercu.acceptees };
      }
      partie.h = { ...partie.h, present: avant };
    }
    return null;
  }, d);
  verifier(mine, 'une montagne où creuser');
  const c = (i) => ({ x: mine.cases[i].x + 0.5, y: mine.cases[i].y + 0.5 });
  await lire(() => window.jeu.session.validerPinceau());
  await lire(() => window.jeu.session.changerOutil('agir'));
  const chantiers = () => !window.jeu.session.partie.etat.simulation.montagne.projets.length;
  verifier(await jusqua(24 * 20, chantiers), 'la première galerie est creusée');
  await lire(() => window.jeu.session.partie.reglerVitesse(0));
  const envoyer = (p) => lire((q) => { const { session: s } = window.jeu; const e = s.partie.etat; s.partie.h = { ...s.partie.h, present: { ...e, simulation: { ...e.simulation, personnes: e.simulation.personnes.map((x) => { const { etage, echelle, ...r } = x; return { ...r, porte: {}, x: q.x, y: q.y, chemin: [], ordres: [], activite: { genre: 'oisif', etape: 'faire' } }; }) } } }; }, p);

  // Dehors : pas de colonne. Toucher l'entrée la montre.
  const bouche = await lire((q) => { const { session: s } = window.jeu; const l = s.partie.etat.simulation.montagne.creusees; return { x: l[0].x + 0.5, y: l[0].y + 0.5, n: l.length, q }; }, d);
  verifier(bouche.n >= 7, `la galerie est ouverte (${bouche.n})`);
  const dehors = { x: mine.a.x * 1.4 - mine.b.x * 0.4, y: mine.a.y * 1.4 - mine.b.y * 0.4 };
  await envoyer(dehors);
  await autour(c(2), 6);
  await attendre(600);
  verifier(!(await vu()).colonne && (await vu()).n === 0, `dehors, pas de colonne (${JSON.stringify(await vu())})`);
  await photo('dehors');
  await t.toucher(await m(c(0).x, c(0).y));
  await attendre(500);
  // Une machine chargée peint l'étage un peu après la colonne.
  for (let i = 0; i < 25 && (await vu()).moteur !== -1; i++) await attendre(300);
  verifier((await vu()).colonne && (await vu()).n === -1 && (await vu()).moteur === -1, `l’entrée ouvre le premier étage (${JSON.stringify(await vu())})`);
  await libre('à l’entrée');
  await photo('entree');

  // Creuser vers le bas : le devis, puis le chantier, puis l'échelle.
  const puits = c(4);
  await t.derouler(await m(puits.x, puits.y));
  verifier(/Mine.*Creuser vers le bas : Un puits et son échelle.*bûche.*Prolonger la galerie.*Faire effondrer/.test(await t.crans()), `ce que l’on peut y faire (${await t.crans()})`);
  await photo('menu-galerie');
  await t.cran('Creuser vers');
  verifier((await t.etat()).simulation.montagne.projets.some((p) => p.puits), 'le puits est un chantier');
  await attendre(500);
  await photo('puits-prevu');
  verifier(await jusqua(24 * 12, chantiers), 'le puits est percé');
  await envoyer(c(1));
  await autour(c(3), 5);
  await attendre(900);
  verifier((await vu()).n === -1 && (await vu()).lui === '−1', `il est sous terre, la colonne le dit (${JSON.stringify(await vu())})`);
  await photo('premier-etage');
  // L'échelle change d'étage ; la pastille aussi ; la flèche aussi.
  await t.toucher(await m(puits.x, puits.y));
  await attendre(500);
  verifier((await vu()).n === -2, 'toucher l’échelle descend le regard');
  await photo('deuxieme-etage');
  await pastille('−1');
  verifier((await vu()).n === -1, 'la pastille ramène au-dessus');
  await page.locator('.etages .fleche-etage').last().click();
  await attendre(400);
  verifier((await vu()).n === -2 && (await page.locator('.moi').isVisible()), 'la flèche descend, et « Moi » est là');
  await libre('avec « Moi »');
  await page.locator('.moi').click();
  await attendre(700);
  verifier((await vu()).n === -1, '« Moi » ramène à son étage');

  // Il descend : l'écran le suit.
  await pastille('−2');
  await t.toucher(await m(puits.x, puits.y + 0.0)).then(() => attendre(300));
  await pastille('−2');
  await t.derouler(await m(puits.x, puits.y));
  verifier(/Mine, étage −2.*Remonter l’échelle.*Prolonger.*Aller ici/.test(await t.crans()), `au pied de l’échelle (${await t.crans()})`);
  await photo('menu-echelle');
  await t.cran('Aller ici');
  await pastille('−1');
  await lire(() => window.jeu.session.partie.reglerVitesse(1));
  await page.waitForFunction(() => window.jeu.session.etages.etageDe('joueur') === -2, null, { timeout: 60000 }).catch(() => {});
  await attendre(700);
  await lire(() => window.jeu.session.partie.reglerVitesse(0));
  verifier((await vu()).n === -2 && (await vu()).lui === '−2', `l’écran l’a suivi (${JSON.stringify(await vu())})`);
  await photo('il-est-descendu');

  // Tracer à cet étage.
  await t.derouler(await m(puits.x + 0.1, puits.y));
  await t.cran('Prolonger');
  verifier(/étage −2/.test(await o.bandeau()) && (await vu()).n === -2, `le pinceau est à cet étage (${await o.bandeau()})`);
  const [dx, dy] = Math.abs(mine.b.x - mine.a.x) > Math.abs(mine.b.y - mine.a.y) ? [0, 1] : [1, 0];
  await o.peindre({ x: puits.x + dx, y: puits.y + dy }, { x: puits.x + dx * 4, y: puits.y + dy * 4 });
  verifier(/\| Galerie, étage −2 : 4/.test(await o.bandeau()), `ce que donnera la galerie (${await o.bandeau()})`);
  await photo('tracer-au-fond');
  await t.main.finir();
  await lire(() => window.jeu.session.changerOutil('agir'));
  verifier((await t.etat()).simulation.montagne.projets.some((p) => p.etage === -2), 'la galerie du fond est un chantier');
  verifier(await jusqua(24 * 12, chantiers), 'elle est creusée');

  // Un filon au bout.
  const bout = { x: puits.x + dx * 4, y: puits.y + dy * 4 };
  await retoucher('return { ...e, simulation: { ...e.simulation, montagne: { ...e.simulation.montagne, filons: [...e.simulation.montagne.filons.filter((f) => f.etage !== -2), { bloc: `${Math.floor(a.x / 3)},${Math.floor(a.y / 3)}`, etage: -2, ressource: "minerai_fer", reste: 45 }] } } };', bout);
  await lire(() => window.jeu.session.changerOutil('agir'));
  await lire(() => window.jeu.session.etages.choisir(-2));
  await attendre(1200);
  const veine = await lire(() => { const { etages: r, recolte } = window.jeu.session; const p = window.jeu.session.partie.etat.simulation.montagne.filons.find((f) => f.etage === -2); const [x, y] = p.bloc.split(',').map(Number); for (let i = -0.75; i < 3.75; i += 0.25) for (let j = -0.75; j < 3.75; j += 0.25) { const q = { x: x * 3 + i, y: y * 3 + j }; const c = recolte.sous(q, 6); if (c?.roche) { recolte.choisir(c, q); if (/^Filon/.test(recolte.lire()?.titre ?? '')) return q; } } return r.n; });
  verifier(typeof veine === 'object', `le filon se touche (${JSON.stringify(veine)})`);
  // Une annonce (« Voir ») peut être posée juste sur le filon : comme un joueur, on pousse un peu la carte pour l'en sortir.
  for (const dy of [0, 2, -2, 3.5, -3.5]) {
    await autour({ x: bout.x, y: bout.y + dy }, 5);
    await attendre(500);
    if (await lire((q) => document.elementFromPoint(q.x, q.y)?.tagName === 'CANVAS', await m(veine.x, veine.y))) break;
  }
  await t.derouler(await m(veine.x, veine.y));
  verifier(/^Filon de fer.*Exploiter ce filon : Il en reste 45/.test(await t.crans()), `le filon (${await t.crans()})`);
  await photo('filon');
  await t.cran('Exploiter');
  const reste = () => window.jeu.session.partie.etat.simulation.montagne.filons.find((f) => f.etage === -2).reste < 41;
  verifier(await jusqua(48, reste), 'il pioche le filon');
  await lire(() => window.jeu.session.partie.reglerVitesse(0));
  await attendre(900);
  await photo('il-pioche');
  await lire(() => { const { session: s } = window.jeu; s.etages.choisir(-2); });
  await t.derouler(await m(veine.x, veine.y));
  await t.cran('Détails');
  await attendre(400);
  verifier(/Étage −2 : fer/.test(await o.carte()), `les filons, étage par étage (${await o.carte()})`);
  await photo('filons-connus');
  await lire(() => window.jeu.session.ouvrir(null));

  // Une mine à cinq étages, sur les écrans les plus bas : tout se voit, et tout se touche.
  if (vue !== 'ordinateur') {
    await lire(() => {
      const { etages: r } = window.jeu.session;
      const creuses = [-1, -2, -3, -4, -5];
      r.vrai = r.lire;
      r.lire = (e) => { const l = r.vrai(e); return l && { ...l, selecteur: { ...l.selecteur, niveaux: [0, ...creuses].map((n) => l.selecteur.niveaux.find((x) => x.n === n) ?? { n, nom: `Étage −${-n}`, gens: 0 }) } }; };
      r.lu = null;
    });
    for (const [width, height] of [[360, 640], [390, 844], [844, 390], [667, 375]]) {
      await page.setViewportSize({ width, height });
      await attendre(700);
      for (const n of [-1, -5]) {
        await lire((x) => window.jeu.session.etages.choisir(x), n);
        await attendre(500);
        const caches = await lire(() => [...document.querySelectorAll('.etages .niveau')].filter((b) => { const r = b.getBoundingClientRect(); return [0.25, 0.5, 0.75].some((k) => document.elementFromPoint(r.left + r.width / 2, r.top + r.height * k) !== b) || r.height < 43.5; }).map((b) => b.textContent));
        const combien = await page.locator('.etages .niveau').count();
        verifier(combien === 6 && !caches.length, `six étages en ${width} × ${height}, de l’étage ${n} : tous se touchent (${combien}, cachés : ${caches})`);
        await libre(`six étages en ${width} × ${height}`);
      }
      await photo(`six-etages-${width}`);
    }
    await lire(() => { const { etages: r } = window.jeu.session; r.lire = r.vrai; r.lu = null; });
    await page.setViewportSize(VUES[vue]);
    await attendre(700);
    await lire(() => window.jeu.session.etages.choisir(-1));
  }

  // Dehors d'un toucher ; puis le parc, une meule et un bas fourneau.
  if ((await vu()).n === 0) await lire(() => window.jeu.session.etages.choisir(-1));
  await attendre(400);
  await pastille('0');
  verifier((await vu()).n === 0 && (await vu()).moteur === 0, 'dehors d’un toucher');
  await envoyer(dehors);
  await attendre(700);
  verifier(!(await vu()).colonne, 'dehors, la colonne a disparu');
  const poses = {};
  for (const type of ['parc_minerai', 'meule_charbon', 'bas_fourneau']) {
    poses[type] = await lire(([q, x]) => {
      const { session: s } = window.jeu;
      s.changerOnglet('jardin'); s.ouvrir(null);
      for (let r = 5; r < 19; r += 1) for (let k = 0; k < 20; k++) {
        const p = { x: q.x + 20 + Math.cos((k * Math.PI) / 10) * r, y: q.y + 20 + Math.sin((k * Math.PI) / 10) * r };
        // Loin les uns des autres : il faut la place d'y travailler.
        if (s.partie.etat.exterieurs.some((y) => Math.hypot(y.x - p.x, y.y - p.y) < 7)) continue;
        s.prendre({ genre: 'exterieur', type: x, modele: 0 });
        s.camera.recadrer({ x0: p.x - 6, y0: p.y - 6, x1: p.x + 6, y1: p.y + 6 }, { anime: false });
        s.toucher(s.camera.versEcran(p), { double: false });
        const e = s.partie.etat.exterieurs.find((y) => y.type === x);
        if (e) { s.prendre(null); s.changerOutil('agir'); return { id: e.id, x: e.x, y: e.y }; }
      }
      return null;
    }, [d, type]);
    verifier(poses[type], `${type} est posé`);
  }
  await o.passer(1);
  verifier(await jusqua(24 * 20, () => window.jeu.session.partie.etat.exterieurs.every((x) => !window.jeu.session.partie.etat.simulation.chantiers.some((q) => q.id === x.id))), 'le parc, la meule et le bas fourneau sont bâtis');
  await lire(() => window.jeu.session.partie.reglerVitesse(0));
  const ouvrir = async (type) => { const p = poses[type]; await envoyer({ x: d.x + 20, y: d.y + 20 }); await lire(() => { window.jeu.session.changerOutil('agir'); }); await autour(p, 6); await attendre(500); await t.toucher(await m(p.x, p.y)); await attendre(700); };
  await ouvrir('meule_charbon');
  verifier(/Meule à charbon.*Charbon de bois.*Commander/.test(await o.carte()), `la fenêtre de la meule (${await o.carte()})`);
  await photo('meule');
  await commanderAtelier(o, 'Charbon de bois');
  await attendre(500);
  verifier(/×\d+\s*Charbon de bois\s*On apporte les matières/.test(await o.carte()), `la fournée est lancée (${await o.carte()})`);
  await photo('meule-lancee');
  await lire(() => window.jeu.session.ouvrir(null));
  await ouvrir('bas_fourneau');
  verifier(/Bas fourneau.*Fer.*Cuivre/.test(await o.carte()), `la fiche du bas fourneau (${await o.carte()})`);
  await photo('bas-fourneau');
  await commanderAtelier(o, 'Fer');
  await attendre(500);
  await photo('bas-fourneau-lance');
  await lire(() => window.jeu.session.ouvrir(null));
  await attendre(2500);
  // À force de creuser, sa pioche a pu casser : une annonce à la fois, « Plus tard » mène à la suivante.
  const autre = () => lire(() => { const { session: s } = window.jeu; const outil = !!s.recolte.offre?.cle.startsWith('outil:'); if (outil) s.recolte.repondreOffre(false); return outil; });
  for (let i = 0; i < 4 && (await autre()); i++) {
    await lire(() => window.jeu.session.partie.reglerVitesse(1));
    await attendre(2500);
    await lire(() => window.jeu.session.partie.reglerVitesse(0));
  }
  verifier(/charbon/i.test(await page.locator('.offre-vie').innerText().catch(() => '')), 'l’annonce dit qu’il manque du charbon');
  await photo('plus-de-charbon');
  const etape = (type, voulu) => `() => { const { simulation: s, exterieurs } = window.jeu.session.partie.etat; const f = s.fours.fournees.find((x) => x.objetId === exterieurs.find((q) => q.type === '${type}').id); return ${voulu}; }`;
  verifier(await jusqua(24 * 6, etape('meule_charbon', "f?.etape === 'cuire'")), 'la meule est au feu');
  await ouvrir('meule_charbon');
  await photo('meule-au-feu');
  await lire(() => window.jeu.session.ouvrir(null));
  verifier(await jusqua(24 * 12, etape('bas_fourneau', "f?.etape === 'cuire'")), 'le bas fourneau est au feu');
  await lire(() => window.jeu.session.partie.reglerVitesse(0));
  await ouvrir('bas_fourneau');
  verifier(/×\d+\s*Fer\s*Se fait tout seul (un jour|\d+ h)/.test(await o.carte()), `il cuit (${await o.carte()})`);
  await photo('bas-fourneau-au-feu');
  await lire(() => window.jeu.session.ouvrir(null));
  verifier(await jusqua(24 * 6, etape('bas_fourneau', '!f')), 'la fournée est sortie');
  // Oisif, il les ramasse aussitôt pour les ranger, et une pioche usée se répare avec : aucune barre ne doit se perdre.
  // Trois barres s'il est passé trois fois au fourneau ; deux si une visite est tombée pendant sa nuit (`SURVEILLER.perte`, une part entière en moins).
  const { stocks: tasDeFer, personnes: gensDuFer, bilan } = (await t.etat()).simulation;
  const la = tasDeFer.reduce((n, s) => n + (s.contenu.fer ?? 0), 0) + gensDuFer.reduce((n, p) => n + (p.porte.fer ?? 0), 0);
  const [faites, employees] = [bilan.fabrique.fer ?? 0, bilan.utilise.fer ?? 0];
  verifier(faites >= 2 && la + employees >= faites - 1e-6, `des barres de fer (${faites} faites, ${la} là, ${employees} employées)`);
  await lire(() => window.jeu.session.partie.reglerVitesse(0));
  verifier(await jusqua(24 * 6, () => { const { stocks } = window.jeu.session.partie.etat.simulation; return stocks.some((s) => s.objetId && window.jeu.session.partie.etat.exterieurs.some((e) => e.id === s.objetId && e.type === 'parc_minerai') && (s.contenu.minerai_fer ?? 0) >= 1); }), 'le minerai est au parc');
  await lire(() => window.jeu.session.partie.reglerVitesse(0));
  await ouvrir('parc_minerai');
  verifier(/Parc à minerai.*Minerai de fer/.test(await o.carte()), `le parc, par sorte (${await o.carte()})`);
  await photo('parc');
  await lire(() => window.jeu.session.ouvrir(null));

  // Faire effondrer : la question, puis y renoncer.
  // Il a vidé le filon entre-temps : on en remet un, pour voir ce qui serait perdu.
  await retoucher('return { ...e, simulation: { ...e.simulation, montagne: { ...e.simulation.montagne, filons: [...e.simulation.montagne.filons.filter((f) => f.etage !== -2), { bloc: `${Math.floor(a.x / 3)},${Math.floor(a.y / 3)}`, etage: -2, ressource: "minerai_fer", reste: 45 }] } } };', bout);
  await envoyer(dehors);
  await autour(c(1), 6);
  await attendre(500);
  await t.toucher(await m(c(0).x, c(0).y));
  await attendre(400);
  await t.derouler(await m(c(1).x, c(1).y));
  await t.entrer('Faire effondrer');
  await page.locator('.question-cran').waitFor({ timeout: 4000 });
  const question = (await page.locator('.question-cran').innerText()).replace(/\s+/g, ' ');
  verifier(/Il reste .*minerai de fer.*perdus.*Tu récupères/.test(question), `la question (${question})`);
  await photo('question');
  await page.locator('.question-cran .oui-cran').click();
  await attendre(500);
  verifier(!!(await t.etat()).simulation.montagne.effondrement, 'c’est décidé');
  await t.derouler(await m(c(1).x, c(1).y));
  await photo('renoncer');
  await t.cran('Y renoncer');
  verifier(!(await t.etat()).simulation.montagne.effondrement, 'on y a renoncé');
  await o.recharger();
  verifier((await t.etat()).simulation.montagne.puits.length === 1, 'tout est là après un rechargement');
  await o.contexte.close();
  console.log(`Les étages de la mine et les fours (${vue}).`);
}

/** « Poser un foyer », sur l'alerte : d'où que l'on regarde, la maison vient au milieu de la place libre. */
async function foyer(vue) {
  const o = await paysNeuf(vue, 'foyer');
  const { page, t, lire, attendre, photo } = o;
  await o.garnir();
  await o.monterMaison();
  verifier(await o.passer(24 * 14, () => !window.jeu.session.partie.etat.simulation.chantiers.length), 'la maison est faite');
  for (const depart of ['loin', 'dezoome']) {
    await lire((d) => {
      const { session: s } = window.jeu;
      s.prendre(null); s.changerOutil('agir');
      const b = s.boiteDe({ genre: 'maison', maisonId: s.partie.etat.maisons[0].id });
      s.camera.rejoindre({ cx: b.x0 - (d === 'loin' ? 10 : 0), cy: b.y1 + (d === 'loin' ? 14 : 0), echelle: d === 'loin' ? 24 : 0.5 });
      // L'alerte du premier hiver, sans attendre l'hiver.
      s.recolte.attente = 1e9;
      s.recolte.grave = { id: 'feu', niveau: 'grave', phrase: 'C’est l’hiver et ta maison n’a pas de feu : pose un foyer.', poser: { type: 'foyer', nom: 'Poser un foyer' } };
      s.version++;
    }, depart);
    await attendre(1500);
    await photo(`${depart}-avant`);
    await page.locator('.geste-alerte').click();
    await attendre(2600);
    const gene = await lire(() => {
      const { session: s } = window.jeu;
      const b = s.boiteDe({ genre: 'maison', maisonId: s.partie.etat.maisons[0].id });
      const [p, q] = [s.camera.versEcran({ x: b.x0, y: b.y0 }), s.camera.versEcran({ x: b.x1, y: b.y1 })];
      const res = p.x < 0 || p.y < 0 || q.x > innerWidth || q.y > innerHeight ? ['écran'] : [];
      for (const sel of ['.haut > button', '.consigne', '.bande', '.outils', '.petite-carte', '.bulle.visible']) for (const e of document.querySelectorAll(sel)) { const r = e.getBoundingClientRect(); if (r.width && p.x < r.right && r.left < q.x && p.y < r.bottom && r.top < q.y) res.push(sel); }
      return [s.camera.vue.echelle, ...res];
    });
    await photo(`${depart}-apres`);
    verifier(gene.length === 1 && gene[0] >= 14, `la maison est entière, assez près, et rien ne la couvre (${gene})`);
  }
  await o.contexte.close();
  console.log(`Le foyer de l’alerte se pose sur la bonne maison (${vue}).`);
}

/** Le domaine des essais (`src/jeu/banc/entrepots.ts`) : une halle, un grenier, des tas ici et là, un buisson récolté, un chantier ; deux transporteurs et l'âne. Et le même sans personne pour porter. */
let domaines = null;
async function preparerDomaines() {
  if (domaines) return domaines;
  const v = await createServer({ logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
  const [M, c, S, F, E] = await Promise.all(['/src/modele/index.ts', '/src/carte/index.ts', '/src/simulation/index.ts', '/src/jeu/banc/ferme.ts', '/src/jeu/banc/entrepots.ts'].map((x) => v.ssrLoadModule(x)));
  M.brancherCarte(c.generateur, c.climatPour);
  const d = E.domaine();
  const p = (x, y) => ({ x: d.o.x + x, y: d.o.y + y });
  const texte = (nom, e) => JSON.stringify({ nom, partie: M.serialiser(e) });
  let e = E.sansSouci(E.vider({ ...d.e, horloge: { ...d.e.horloge, heure: 8, vitesse: 0 } }), true);
  e = F.avecSim(e, { personnes: e.simulation.personnes.map((q) => (q.id === 'joueur' ? { ...q, ...p(17, 14), chemin: [] } : q)) });
  // Un meuble en chantier, et le tas de planches qui l'attend.
  const r = M.poserMeuble(e, { type: 'table_bois', point: p(9, 7.6) });
  if (!r.ok) throw new Error(r.raison);
  e = S.avancer(r.etat, 1 / 60);
  e = E.garnir(E.garnir(E.garnir(e, d.buchers[0], 'bois', 14), d.grenier, 'ble', 22), d.caisse, 'legumes', 6);
  for (const [r2, q, x, y] of [['bois', 24, 26, 18], ['bois', 24, 34, 14], ['pierre', 12, 30, 22], ['fruits', 3, 27.5, 21], ['planches', 6, 16.5, 9]]) e = F.donner(e, r2, q, p(x, y));
  const seul = e;
  for (const [i, x] of [19, 21].entries()) e = E.engagerA(e, 'transporteur', p(x, 15), i);
  // Colin à la brouette, Aubin avec l'âne et la charrette qu'on lui a confiés : on s'arrête quand les deux rapportent quelque chose.
  let roues = E.sansSouci(E.vider({ ...d.e, horloge: { ...d.e.horloge, heure: 8, vitesse: 1 } }));
  roues = F.avecSim(roues, { personnes: roues.simulation.personnes.map((q) => (q.id === 'joueur' ? { ...q, ...p(17, 14), chemin: [] } : q)) });
  for (const [i, x] of [19, 21].entries()) roues = E.engagerA(roues, 'transporteur', p(x, 16), i);
  roues = E.garnir(E.garnir(roues, d.buchers[0], 'planches', 5), d.buchers[0], 'bois', 2);
  const aConfier = JSON.stringify({ nom: 'Clairval', partie: M.serialiser({ ...F.avecSim(roues, { attelage: { ...roues.simulation.attelage, charrettes: [{ id: 'charrette-900', ...p(27, 27), angle: 0 }] } }), horloge: { ...roues.horloge, vitesse: 0 } }) });
  for (const [r2, q, x, y] of [['bois', 40, 40, 22], ['pierre', 12, 43, 24], ['fruits', 3, 41, 26], ['bois', 30, 42, 34], ['pierre', 14, 44, 36]]) roues = F.donner(roues, r2, q, p(x, y));
  roues = F.avecSim(roues, { attelage: { ...roues.simulation.attelage, charrettes: [{ id: 'charrette-900', ...p(27, 27), angle: 0 }], brouettes: [{ id: 'brouette-900', ...p(22, 18), angle: 0 }, { id: 'brouette-901', ...p(16.5, 12.5), angle: 2.2 }] } });
  for (const f of [(e2) => S.confier(e2, 'ouvrier-1', { charrette: 'charrette-900' }), (e2) => S.reglerEntrepot(e2, `maison/${d.halle}`, 'bois', 70), (e2) => S.reglerEntrepot(e2, `maison/${d.halle}`, 'pierre', 20)]) { const r3 = f(roues); if (!r3.ok) throw new Error(r3.raison); roues = r3.etat; }
  const rapporte = (e2, id, avec) => { const q = e2.simulation.personnes.find((x) => x.id === id); return q.mene?.avec === avec && q.activite.etape === 'livrer' && q.activite.reste === undefined && q.chemin.length > 0; };
  let k2 = 0;
  while (k2++ < 1500 && !(rapporte(roues, 'ouvrier-0', 'brouette') && rapporte(roues, 'ouvrier-1', 'charrette'))) roues = S.avancer(roues, 1 / 60);
  if (k2 > 1500) throw new Error('la brouette et la charrette ne se croisent pas');
  roues = S.avancer(roues, 12 / 60);
  // Un jour de plus, deux lieux réglés, et personne pour porter : l'alerte est là.
  let attente = seul;
  for (const [k, r2, n] of [[`maison/${d.halle}`, 'bois', 40], [`objet/${d.grenier}`, 'ble', 40]]) { const r3 = S.reglerEntrepot(attente, k, r2, n); if (!r3.ok) throw new Error(r3.raison); attente = r3.etat; }
  attente = S.avancer({ ...attente, horloge: { ...attente.horloge, vitesse: 1 } }, 26);
  if (!S.alertes(attente).some((a) => a.id === 'entrepots')) throw new Error('pas d’alerte');
  // Du blé, une meule à bras et un four : le pain se fait tout seul ; les briques attendent leur meule. Une aire de dépôt pleine de sacs, de paniers et de pots.
  let fabrique = E.sansSouci(E.vider({ ...d.e, horloge: { ...d.e.horloge, jour: 60, heure: 8, vitesse: 1 } }));
  fabrique = F.avecSim(fabrique, { personnes: fabrique.simulation.personnes.map((q) => (q.id === 'joueur' ? { ...q, ...p(17, 14), chemin: [], autonome: true } : q)) });
  const poser = (r3) => { if (!r3.ok) throw new Error(r3.raison); fabrique = r3.etat; };
  for (const [i, type] of ['meule_bras', 'huche_pain', 'huche_pain'].entries()) poser(M.poserMeuble(fabrique, { type, point: p(5.2 + i * 1.95, 7.7), angle: 0 }));
  poser(M.poserExterieur(fabrique, { type: 'four_banal', point: p(22, 20) }));
  poser(M.poserExterieur(fabrique, { type: 'aire_depot', point: p(30, 12) }));
  const aire = fabrique.exterieurs.at(-1).id;
  fabrique = F.donner(F.batiTout(fabrique), 'outils', 6, p(10, 13));
  for (const [i, v2] of ['meunier', 'boulanger'].entries()) fabrique = E.engagerA(fabrique, v2, p(17 + i, 13), i);
  for (const [i, [r2, q]] of [['farine', 20], ['legumes', 40], ['fruits', 5], ['poterie', 20], ['fer', 40], ['laine', 30], ['poisson', 40], ['sel', 10], ['bois', 40]].entries()) { poser(S.reglerCase(fabrique, aire, i, r2)); fabrique = E.garnir(fabrique, aire, r2, q); }
  fabrique = F.donner(F.donner(fabrique, 'ble', 24, p(16, 16)), 'bois', 20, p(18, 17));
  // La farine de l'aire est gardée là : celle du pain vient du blé.
  for (const [k, r2, n] of [[`objet/${aire}`, 'farine', 20], [`maison/${d.halle}`, 'pain', 20], [`maison/${d.halle}`, 'pierre', 20], [`maison/${d.halle}`, 'briques', 12]]) poser(S.reglerEntrepot(fabrique, k, r2, n));
  // On ne fabrique plus sans qu'on le demande : ici, chacun a coché « Produire tout seul ».
  fabrique = E.quiProduisent(fabrique);
  domaines = { fabrique: texte('Clairval', { ...fabrique, horloge: { ...fabrique.horloge, vitesse: 0 } }), d, equipe: texte('Clairval', e), seul: texte('Clairval', seul), aConfier, roues: texte('Clairval', { ...roues, horloge: { ...roues.horloge, vitesse: 0 } }), attente: texte('Clairval', { ...attente, horloge: { ...attente.horloge, vitesse: 0 } }), o: d.o };
  await v.close();
  return domaines;
}
/** Dire combien garder sous une halle, voir les transporteurs s'en charger, et lire pourquoi il en manque. */
let cieux = null;
/** La même ferme par tous les temps (`src/jeu/banc/ciel.ts`). */
async function preparerCieux() {
  if (cieux) return cieux;
  const v = await createServer({ logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
  const [M, c, F] = await Promise.all(['/src/modele/index.ts', '/src/carte/index.ts', '/src/jeu/banc/ciel.ts'].map((x) => v.ssrLoadModule(x)));
  M.brancherCarte(c.generateur, c.climatPour);
  const { f, etats, champ, pre } = F.sousLeCiel();
  cieux = { f, champ, pre, textes: Object.fromEntries(Object.entries(etats).map(([k, e]) => [k, JSON.stringify({ nom: 'La ferme', partie: M.serialiser({ ...e, horloge: { ...e.horloge, vitesse: 0 } }) })])), etats: Object.fromEntries(Object.entries(etats).map(([k, e]) => [k, { simulation: e.simulation, horloge: e.horloge }])) };
  await v.close();
  return cieux;
}
/** Le temps qu'il fait : ce que l'on lit, ce que l'on voit, ce que l'on règle, et ce que l'on fait contre lui. */
async function meteo(vue) {
  const { f, textes, etats, champ } = await preparerCieux();
  let o = await paysNeuf(vue, 'meteo', undefined, textes.beau);
  let { page, t, lire, photo } = o;
  const ecran = page.viewportSize();
  const pause = (n) => lire((x) => window.jeu.session.partie.reglerVitesse(x), n);
  /** Cette ferme toute bâtie a fait monter de niveau d'un coup : on écarte l'annonce. */
  const plusTard = async () => { await o.attendre(2500); for (let k = 0; k < 4 && !(await page.locator('.offre-vie').isVisible()); k++) { await remettre(o); await o.attendre(1200); } };
  /** La proposition attendue est là : on l'ouvre. */
  const proposition = async (mot) => { await page.waitForFunction((x) => { const q = document.querySelector('.offre-vie'); return q?.offsetParent && q.textContent.includes(x); }, mot, { timeout: 20000 }); await ouvrirMessage(o); };
  /** La même ferme, un autre jour : seuls la date et ce que les gens ont fait changent. */
  const sous = async (nom, echelle = 14) => {
    await lire((x) => { const { session: s, moteur: m } = window.jeu; m.ciel.regule = false; s.partie.remplacer({ ...s.partie.etat, simulation: x.simulation, horloge: { ...x.horloge, vitesse: 0 } }); s.version++; }, etats[nom]);
    await pause(0);
    await o.autour(f.milieu, echelle);
    await o.attendre(3500);
    return lire(() => { const { ciel: c } = window.jeu.moteur; return { temps: c.temps, force: c.force, bouge: c.bouge, sombre: c.voile.sombre }; });
  };
  await pause(0);
  // Près de l'heure, le temps ; un toucher dit aujourd'hui et demain.
  verifier(await page.locator('.heure .cadran.ciel svg').isVisible(), 'l’icône du temps est près de l’heure');
  await page.locator('.heure').click();
  await o.attendre(300);
  const fiche = page.locator('.fiche-ciel');
  verifier(/Aujourd’hui/.test(await fiche.innerText()) && /Demain/.test(await fiche.innerText()), `aujourd’hui et demain (${await fiche.innerText()})`);
  const b = await fiche.boundingBox();
  verifier(b.x >= 0 && b.y >= 0 && b.x + b.width <= ecran.width && b.y + b.height <= ecran.height, `la fiche tient dans l’écran (${JSON.stringify(b)})`);
  const { titre, voix, court, haut, lignes } = await lire(() => { const x = document.querySelector('.fiche-ciel'); const voix = x.querySelector('.titre-ciel .voix-r'); const t = x.querySelector('.titre-ciel').cloneNode(true); t.querySelector('.voix-r').remove(); return { titre: t.textContent, voix: voix.textContent, court: x.querySelector('.titre-ciel [aria-hidden]').textContent, haut: document.querySelector('.haut .date').textContent, lignes: [...x.querySelectorAll('.ligne-ciel')].map((l) => l.offsetHeight) }; });
  verifier(/^(Printemps|Été|Automne|Hiver) \d+, an \d+\s+l(e |’)\S+ (dans \d+ jours|demain)$/.test(titre.trim()), `la saison, l’année, et la suivante (${titre})`);
  verifier(court === haut && /^(Printemps|Été|Automne|Hiver), jour \d+, année \d+$/.test(voix), `la même date qu’en haut de l’écran, en entier pour la voix (${court} ; ${haut} ; ${voix})`);
  verifier(b.width <= 316 && lignes.length >= 2 && lignes.every((x) => x >= 34), `des lignes serrées (${b.width}, ${lignes})`);
  const croix = await page.locator('.fermer-ciel').boundingBox();
  verifier(croix.width >= 44 && croix.height >= 44, 'la croix se touche facilement');
  await page.mouse.click(ecran.width / 2, ecran.height * 0.7);
  await o.attendre(300);
  verifier(!(await fiche.isVisible()), 'un toucher ailleurs la referme');
  // Tous les temps, de jour puis de nuit.
  const clair = await lire(() => window.jeu.moteur.envDessine.ambiance);
  for (const nom of ['pluie', 'orage', 'neige', 'brume', 'vent']) {
    const c = await sous(nom);
    verifier(c.temps === nom && c.force > 0.3 && c.bouge, `${nom} se voit (${JSON.stringify(c)})`);
    if (nom !== 'vent') verifier((await lire(() => window.jeu.moteur.envDessine.ambiance)) !== clair, `${nom} change la couleur du ciel`);
    if (vue === 'portrait' || nom !== 'vent') await photo(nom);
  }
  for (const nom of ['nuit_pluie', 'nuit_neige']) { const c = await sous(nom); verifier(c.force > 0.05, `${nom} (${JSON.stringify(c)})`); await photo(nom); }
  // Dans une maison ouverte, il ne pleut pas : deux images de suite, le dedans ne change pas, le dehors si.
  await sous('orage');
  const maison = await lire(() => { const { session: s } = window.jeu; const h = s.partie.etat.maisons[1]; if (!s.toits.has(h.id)) s.basculerToitDe(h.id); s.version++; return { x: h.x, y: h.y }; });
  const dedans = { x: f.o.x + f.l + 9.5, y: f.o.y + 3.5 };
  await o.autour(dedans, 6);
  await o.attendre(2000);
  // Le toit s'est effacé, et ses meubles sont peints : sinon c'est lui que l'on verrait changer.
  await page.waitForFunction(() => { const { moteur: m, session: s } = window.jeu; return !m.toitsEnAttente().length && !m.manque && [...s.toits].every((x) => (m.toits.get(x)?.t ?? 1) < 0.01); }, null, { timeout: 60000 });
  await o.attendre(4000);
  const change = (p) => lire(async (q) => {
    const c = document.querySelector('canvas.scene'); const k = c.width / c.clientWidth; const e = window.jeu.session.camera.versEcran(q);
    const lu = () => { const x = document.createElement('canvas'); [x.width, x.height] = [70, 70]; const g = x.getContext('2d'); g.drawImage(c, e.x * k - 35, e.y * k - 35, 70, 70, 0, 0, 70, 70); return g.getImageData(0, 0, 70, 70).data; };
    let n = 0;
    // Une machine chargée peut ne rien recomposer en un quart de seconde : on compare deux images vraiment différentes, jamais la même deux fois.
    const { moteur: m } = window.jeu;
    const suivantes = async () => { let vues = 0; let de = m.composeA; const debut = performance.now(); while ((vues < 3 || performance.now() - debut < 260) && performance.now() - debut < 10000) { await new Promise((r) => setTimeout(r, 15)); if (m.composeA !== de) { vues++; de = m.composeA; } } };
    for (let i = 0; i < 6; i++) { const a = lu(); await suivantes(); const z = lu(); // La lueur d'un éclair éclaircit tout d'un bloc, dedans comme dehors : on l'ôte. Une goutte, elle, ne change que quelques points.
      let lueur = 0; for (let j = 0; j < a.length; j += 4) lueur += (z[j] - a[j]) / (a.length / 4);
      for (let j = 0; j < a.length; j += 4) if (Math.abs(z[j] - a[j] - lueur) > 14) n++; }
    return n;
  }, p);
  const [interieur, exterieur] = [await change({ x: dedans.x - 1.2, y: dedans.y + 0.4 }), await change({ x: dedans.x, y: dedans.y + 5.5 })];
  verifier(exterieur > 60 && interieur < exterieur / 4, `il ne pleut pas dans la maison ouverte (dedans ${interieur}, dehors ${exterieur} ; ${JSON.stringify(maison)})`);
  await photo('maison-ouverte');
  // Il va geler : un seul bouton, dans la fiche, couvre tous les champs ; puis il n'y est plus.
  await sous('gelee');
  await page.locator('.heure').click();
  const couvrir = fiche.locator('button', { hasText: 'Couvrir' });
  const place = await couvrir.boundingBox();
  verifier(place.width >= 44 && place.height >= 44, `« Couvrir » se touche facilement (${JSON.stringify(place)})`);
  await photo('gelee');
  await couvrir.click();
  await o.attendre(300);
  verifier(await lire((c) => window.jeu.session.partie.etat.simulation.personnes[0].ordres[0]?.cle === `d:meteo/paille/${c}`, champ), 'il couvre le champ d’abord');
  verifier(/Il couvre ton champ/.test(await fiche.innerText()) && !(await couvrir.count()), `c’est demandé (${await fiche.innerText()})`);
  await page.locator('.fermer-ciel').click();
  // Le Menu : alléger, couper.
  await sous('orage');
  await t.bouton('Menu', '.outils');
  const segments = page.locator('.reglage-ciel .segments button');
  await segments.first().scrollIntoViewIfNeeded();
  for (const x of await segments.all()) { const q = await x.boundingBox(); verifier(q.height >= 44 && q.width >= 44, `les choix se touchent facilement (${JSON.stringify(q)})`); }
  await photo('reglage');
  const plein = await lire(() => window.jeu.moteur.ciel.combien(780, 1688, 2));
  await segments.nth(1).click();
  await o.attendre(400);
  const leger = await lire(() => window.jeu.moteur.ciel.combien(780, 1688, 2));
  verifier(leger > 0 && leger < plein / 2, `légères : ${leger} gouttes au lieu de ${plein}`);
  await segments.nth(2).click();
  await o.attendre(600);
  verifier(await lire(() => !window.jeu.moteur.ciel.bouge && window.jeu.moteur.ciel.voile.sombre > 0.5 && localStorage.getItem('royaume.ciel') === 'coupees'), 'coupées : plus une goutte, le ciel reste gris');
  await segments.nth(0).click();
  // Le petit écran : rien ne déborde en haut.
  if (vue === 'portrait') {
    await lire(() => window.jeu.session.ouvrir(null));
    await page.setViewportSize({ width: 360, height: 740 });
    await o.attendre(800);
    const haut = await lire(() => [...document.querySelectorAll('.haut > *')].filter((x) => x.offsetParent).map((x) => { const r = x.getBoundingClientRect(); return [x.className, r.left, r.right, x.scrollWidth - x.clientWidth]; }));
    verifier(haut.every(([, g, d, trop]) => g >= 0 && d <= 360.5 && trop <= 1), `à 360 px, la barre du haut tient (${JSON.stringify(haut)})`);
    const [svg, mots] = [await page.locator('.cadran.ciel').boundingBox(), await page.locator('.heure .moment').boundingBox()];
    verifier(svg.x + svg.width <= mots.x + 0.5, 'l’icône ne touche pas la date');
    await page.locator('.heure').click();
    await o.attendre(300);
    await photo('fiche-360');
    await page.locator('.fermer-ciel').click();
    await page.setViewportSize(ecran);
    await o.attendre(500);
  }
  await o.contexte.close();
  // L'orage arrive : chacun s'abrite, puis reprend.
  o = await paysNeuf(vue, 'meteo-b', undefined, textes.avant);
  ({ page, t, lire, photo } = o);
  await lire(() => { window.jeu.moteur.ciel.regule = false; window.jeu.session.partie.reglerVitesse(3); });
  await t.bouton('Agir', '.outils');
  verifier(await o.passer(3, () => window.jeu.session.partie.etat.simulation.personnes.some((p) => p.activite.genre === 's_abriter' && p.activite.etape === 'faire')), 'sous l’orage, quelqu’un s’est abrité');
  await o.autour(f.milieu, 14);
  await photo('on-s-abrite');
  verifier(await o.passer(6, () => !window.jeu.session.partie.etat.simulation.personnes.some((p) => p.activite.genre === 's_abriter')), 'l’orage passé, tout le monde reprend');
  await o.contexte.close();
  // La veille de la pluie : le foin.
  o = await paysNeuf(vue, 'meteo-c', undefined, textes.veille);
  ({ page, t, lire, photo } = o);
  await t.bouton('Agir', '.outils');
  await plusTard();
  await proposition('Rentrer le foin');
  verifier(/Pluie demain/.test(await page.locator('.offre-vie').innerText()), 'la veille, on parle du foin');
  await photo('foin-la-veille');
  await page.locator('.offre-vie .principal', { hasText: 'Rentrer le foin' }).click();
  await o.attendre(400);
  verifier(await lire(() => window.jeu.session.partie.etat.simulation.personnes[0].ordres.some((x) => x.cle?.startsWith('d:elevage/pre/'))), 'il va le rentrer');
  await o.contexte.close();
  // Deux jours avant la gelée : les pois.
  o = await paysNeuf(vue, 'meteo-d', undefined, textes.gelee);
  ({ page, t, lire, photo } = o);
  await t.bouton('Agir', '.outils');
  await plusTard();
  await proposition('Couvrir');
  await photo('gelee-annoncee');
  await lire(() => window.jeu.session.partie.reglerVitesse(0));
  const p = await lire((id) => window.jeu.session.partie.etat.simulation.parcelles.find((x) => x.id === id), champ);
  await o.autour(p, 7);
  await t.derouler(await o.m(p.x + 1, p.y + 1));
  verifier(/Couvrir de paille/.test(await t.crans()), `le champ propose la paille (${await t.crans()})`);
  await photo('couvrir-le-champ');
  await t.cran('Couvrir de paille');
  await lire(() => window.jeu.session.partie.reglerVitesse(3));
  verifier(await o.passer(8, () => Object.values(window.jeu.session.partie.etat.simulation.meteo.paille ?? {}).some((x) => x.couvert)), 'le champ est couvert');
  await o.contexte.close();
}
async function entrepots(vue) {
  const { d, equipe, seul, attente, aConfier, roues, fabrique, o: coin } = await preparerDomaines();
  const halle = { x: coin.x + 9, y: coin.y + 7.5 };
  const bucher = { x: coin.x + 11.5, y: coin.y + 6 };
  const cle = `maison/${d.halle}`;
  let o = await paysNeuf(vue, 'entrepots', undefined, equipe);
  let { page, t, lire, photo } = o;
  const bouton = async (c) => { await page.locator(`[data-cle="entrepot/${c}"]`).evaluate((x) => x.scrollIntoView({ block: 'center' })); await page.locator(`[data-cle="entrepot/${c}"]`).click(); await o.attendre(400); };
  const texte = async () => (await page.locator('.royaume').innerText()).replace(/\s+/g, ' ');
  const regle = (r) => lire((x) => window.jeu.session.partie.etat.simulation.entrepots?.[0]?.regles[x]?.garder ?? 0, r);
  const tient = () => lire(() => window.jeu.session.partie.etat.simulation.stocks.filter((s) => s.genre === 'reserve').reduce((n, s) => n + (s.contenu.bois ?? 0), 0));
  await t.bouton('Agir', '.outils');
  await lire((x) => { const { session: s } = window.jeu; if (!s.toits.has(x)) s.basculerToitDe(x); }, d.halle);
  await o.autour(halle, vue === 'portrait' ? 7 : 6);
  await o.attendre(1500);
  await photo('la-halle');
  await t.derouler(await o.m(bucher.x, bucher.y));
  verifier(/Quantités à garder/.test(await t.crans()), `le doigt tenu sur le bûcher (${await t.crans()})`);
  await photo('le-petit-menu');
  await t.cran('Quantités à garder');
  await page.waitForSelector('.royaume .entrepot-r', { timeout: 20000 });
  verifier(/Halle Voir Place prise : \d+ sur \d+ Dépôt de transit On y dépose, rien n’y reste Non Oui À garder Rien de réglé/.test(await texte()), `l’écran de la halle s’ouvre (${await texte()})`);
  await photo('rien-de-regle');
  // Garder ce qu'il y a, puis davantage de bûches.
  await bouton('aujourdhui');
  verifier((await regle('bois')) === 14 && (await regle('legumes')) === 6, `ce qu’il y a aujourd’hui (${await regle('bois')}, ${await regle('legumes')})`);
  await bouton('plus/bois');
  await bouton('plus/bois');
  verifier((await regle('bois')) === 40, `deux crans de plus (${await regle('bois')})`);
  await toucherCle(o, 'rangee/lieu-ajouter');
  await photo('ajouter-une-ressource');
  await bouton('ajout/pierre');
  verifier((await regle('pierre')) === 5, 'la pierre aussi');
  await page.locator('[data-cle="entrepot/champ/pierre"]').fill('12');
  await page.locator('[data-cle="entrepot/champ/pierre"]').blur();
  await o.attendre(500);
  verifier((await regle('pierre')) === 12, `écrit au clavier (${await regle('pierre')})`);
  // Tenir « + » : d'un cran à l'autre, et l'on ne règle qu'en levant le doigt.
  const plus = page.locator('[data-cle="entrepot/plus/pierre"]');
  await plus.dispatchEvent('pointerdown', { button: 0, pointerType: 'touch' });
  await o.attendre(1000);
  verifier((await regle('pierre')) === 12, 'rien n’est réglé tant que le doigt est posé');
  await plus.dispatchEvent('pointerup', { button: 0, pointerType: 'touch' });
  await o.attendre(400);
  verifier((await regle('pierre')) >= 40, `plusieurs crans d’un coup (${await regle('pierre')})`);
  await page.locator('[data-cle="entrepot/champ/pierre"]').fill('12');
  await page.locator('[data-cle="entrepot/champ/pierre"]').blur();
  await o.attendre(500);
  await bouton('nom/pierre');
  verifier(/Tes transporteurs sont occupés/.test(await texte()), 'la raison se lit');
  await photo('un-manque');
  if (vue === 'portrait') {
    await page.setViewportSize({ width: 360, height: 740 });
    await o.attendre(600);
    await photo('un-manque-360');
    verifier(await lire(() => [...document.querySelectorAll('.entrepot-r, .entrepot-r *')].every((x) => x.getBoundingClientRect().right <= innerWidth + 0.5)), 'tout tient à 360 pixels');
    await page.setViewportSize(VUES.portrait);
  }
  await page.locator('[data-cle="retour-reserves"]').click();
  await o.attendre(500);
  verifier(/Quantités à garder 1 réglée/.test(await texte()), 'la rangée dit combien de lieux sont réglés');
  await toucherCle(o, 'rangee/garder');
  verifier(/2 quantités? sur 3|1 quantité sur 3/.test(await texte()), 'une ligne par lieu');
  await photo('une-ligne-par-lieu');
  await page.locator('.royaume .retour').click();
  // Ils s'y mettent.
  await lire(() => window.jeu.session.partie.reglerVitesse(1));
  verifier(await o.passer(4, () => window.jeu.session.partie.etat.simulation.personnes.some((p) => p.activite.cle?.startsWith('m:') && p.activite.etape === 'livrer')), 'l’un d’eux rapporte des bûches');
  await lire(() => window.jeu.session.partie.reglerVitesse(0));
  const qui = await lire(() => { const { id, x, y } = window.jeu.session.partie.etat.simulation.personnes.find((p) => p.activite.cle?.startsWith('m:') && p.activite.etape === 'livrer'); return { id, x, y }; });
  await o.autour(qui, 3.5);
  await o.attendre(2500);
  await photo('il-rapporte');
  await lire(() => window.jeu.session.ouvrirRoyaume('Gens'));
  await page.waitForSelector('.royaume:visible');
  verifier(/Rapporte \d+ /.test(await texte()), 'sa phrase dit ce qu’il porte');
  await page.locator('.royaume .retour').click();
  await lire((c) => window.jeu.session.ouvrirRoyaume('Réserves', { ecran: 'entrepot', id: c }), cle);
  await page.waitForSelector('.royaume .entrepot-r');
  // Il rapporte des bûches ou des pierres : c'est sous la bonne que cela se lit.
  const apporte = await lire((x) => { const { porte } = window.jeu.session.partie.etat.simulation.personnes.find((p) => p.id === x); return porte.pierre ? 'pierre' : 'bois'; }, qui.id);
  await bouton(`nom/${apporte}`);
  verifier(/en apporte \d+/.test(await texte()), `on lit qui en apporte (${apporte} : ${await texte()})`);
  await photo('quelqu-un-en-apporte');
  await page.locator('.royaume .retour').click();
  await lire(() => window.jeu.session.partie.reglerVitesse(1));
  verifier(await o.passer(60, () => window.jeu.session.partie.etat.simulation.stocks.filter((s) => s.genre === 'reserve').reduce((n, s) => n + (s.contenu.bois ?? 0), 0) >= 40), 'les quarante bûches sont là');
  verifier(await o.passer(60, () => window.jeu.session.partie.etat.simulation.stocks.filter((s) => s.genre === 'reserve').reduce((n, s) => n + (s.contenu.pierre ?? 0), 0) >= 11.5), 'les pierres aussi');
  await lire(() => window.jeu.session.partie.reglerVitesse(0));
  verifier((await tient()) >= 40, 'le compte est bon');
  await lire((c) => window.jeu.session.ouvrirRoyaume('Réserves', { ecran: 'entrepot', id: c }), cle);
  await page.waitForSelector('.royaume .entrepot-r');
  await photo('tout-est-tenu');
  // « Au plus » : le trop-plein s'en ira, s'il a une autre place. Et ce lieu passe en premier.
  await bouton('nom/bois');
  await bouton('limiter/bois');
  verifier((await lire(() => window.jeu.session.partie.etat.simulation.entrepots[0].regles.bois.max)) >= 40, 'la limite part de ce qu’il y a');
  await page.locator('[data-cle="entrepot/champ/max/bois"]').fill('10');
  await page.locator('[data-cle="entrepot/champ/max/bois"]').blur();
  await o.attendre(500);
  const max = () => lire(() => window.jeu.session.partie.etat.simulation.entrepots[0].regles.bois.max);
  verifier((await max()) === 10 && (await regle('bois')) === 10, `au plus dix, et l’on n’en garde pas davantage (${await max()}, ${await regle('bois')})`);
  verifier(/de trop, mais il n’y a de place nulle part ailleurs/.test(await texte()), 'ce qui est de trop se dit');
  await photo('au-plus');
  if (vue === 'portrait') {
    await page.setViewportSize({ width: 360, height: 740 });
    await o.attendre(600);
    await photo('au-plus-360');
    verifier(await lire(() => [...document.querySelectorAll('.entrepot-r, .entrepot-r *')].every((x) => x.getBoundingClientRect().right <= innerWidth + 0.5)), 'tout tient à 360 pixels');
  }
  await toucherCle(o, 'rangee/lieu-ordre');
  await bouton('priorite/3');
  verifier((await lire(() => window.jeu.session.partie.etat.simulation.entrepots[0].priorite)) === 3, 'servi en premier');
  await photo('en-premier');
  if (vue === 'portrait') await page.setViewportSize(VUES.portrait);
  await page.locator('[data-cle="retour-reserves"]').click();
  await o.attendre(500);
  if (!(await page.locator('.royaume .dedans-std').count())) await toucherCle(o, 'rangee/garder');
  verifier(/En premier\./.test(await texte()), 'sa ligne le dit');
  await o.contexte.close();
  // Un jour sans que personne n'en apporte : une seule alerte, que l'on ouvre ou que l'on glisse.
  o = await paysNeuf(vue, 'entrepots-alerte', undefined, attente);
  ({ page, t, lire, photo } = o);
  if (await page.locator('.invite.debuts > .fermer').isVisible()) await taper(o, '.invite.debuts > .fermer');
  const dite = () => lire(() => { const b = document.querySelector('.alerte-grave'); return b?.offsetParent ? b.textContent.replace(/\s/g, ' ') : ''; });
  await page.waitForFunction(() => /choses à garder dans 2 lieux/.test((document.querySelector('.alerte-grave')?.textContent ?? '').replace(/\s/g, ' ')), null, { timeout: 20000 });
  // Les fêtes du niveau parlent d'abord, l'une après l'autre : on les remet à plus tard, jusqu'à ce que l'alerte reste seule un moment.
  const seule = async () => {
    for (let calme = 0, k = 0; calme < 4 && k < 40; k++) {
      if (await remettre(o)) calme = 0; else calme = (await dite()) ? calme + 1 : 0;
      await o.attendre(700);
    }
  };
  await seule();
  verifier(/engage un transporteur/.test(await dite()), `la raison est claire (${await dite()})`);
  await photo('une-seule-alerte');
  await ouvrirMessage(o);
  await photo('alerte-ouverte');
  await page.locator('.alerte-grave').click();
  await page.waitForSelector('.royaume:visible');
  verifier(/Quantités à garder/.test(await texte()), 'elle mène aux quantités à garder');
  await page.locator('.royaume .retour').click();
  await seule();
  if (o.ordi) await page.locator('.ecarter-alerte').click();
  else {
    const b = await page.locator('.boite-alerte').boundingBox();
    const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
    await t.glisser([{ x: x - 60, y }, { x: x + 90, y: y + 4 }]);
  }
  await o.attendre(2500);
  verifier(!/à garder/.test(await dite()), 'glissée, elle s’en va');
  await photo('ecartee');
  await t.bouton('Royaume', '.outils');
  await page.waitForSelector('.royaume:visible');
  verifier(/choses à garder dans 2 lieux/.test(await texte()), 'elle se lit toujours dans Aujourd’hui');
  await o.contexte.close();
  // Seul : personne pour porter, mais « Le remplir maintenant ».
  o = await paysNeuf(vue, 'entrepots-seul', undefined, seul);
  ({ page, t, lire, photo } = o);
  await lire((c) => window.jeu.session.ouvrirRoyaume('Réserves', { ecran: 'entrepot', id: c }), cle);
  await page.waitForSelector('.royaume .entrepot-r');
  await toucherCle(o, 'rangee/lieu-ajouter');
  await bouton('ajout/bois');
  await bouton('plus/bois');
  await bouton('nom/bois');
  verifier(/Personne pour porter/.test(await texte()), 'on dit qu’il n’y a personne');
  await photo('personne-pour-porter');
  await bouton('remplir');
  verifier(/Ton personnage s’en charge/.test(await texte()), 'l’ordre est donné');
  await page.locator('.royaume .retour').click();
  await t.bouton('Agir', '.outils');
  await lire(() => window.jeu.session.partie.reglerVitesse(1));
  verifier(await o.passer(4, () => window.jeu.session.partie.etat.simulation.personnes[0].porte.bois > 0), 'il va chercher des bûches');
  await lire(() => window.jeu.session.partie.reglerVitesse(0));
  await photo('sur-ordre');
  await o.contexte.close();
  // Ce qui manque se fabrique tout seul, pour qui on l'a coché : la chaîne, les blocages, les cases à cocher, et les cases de l'aire vues de près.
  o = await paysNeuf(vue, 'entrepots-fabrique', undefined, fabrique);
  ({ page, t, lire, photo } = o);
  await o.autour({ x: coin.x + 30, y: coin.y + 12 }, 3.2);
  await o.attendre(2000);
  await photo('aire-garnie');
  if (vue === 'portrait') await page.setViewportSize({ width: 360, height: 740 });
  await lire((c) => window.jeu.session.ouvrirRoyaume('Réserves', { ecran: 'entrepot', id: c }), cle);
  await page.waitForSelector('.royaume .entrepot-r');
  const large = () => lire(() => { const r = document.querySelector('.royaume'); return [...r.querySelectorAll('.entrepot-r .ligne-r, .nom-lieu, .raison-lieu, .puce-lieu, .case-file')].filter((x) => x.offsetParent && x.scrollWidth > x.clientWidth + 1).map((x) => x.textContent.slice(0, 40)); });
  const dits = {};
  for (const [i, r] of ['pain', 'briques'].entries()) {
    await bouton(`nom/${r}`);
    dits[r] = await texte();
    verifier(!(await large()).length, `rien ne déborde (${(await large()).join(' | ')})`);
    await photo(`fabrique-${i + 1}`);
  }
  verifier(/D’abord : farine ← blé \(meule à bras, Colin\)/.test(dits.pain) && /Se fabrique ici : pain ← farine et bois \(four du village, Aubin\)/.test(dits.pain), `la chaîne se lit, avec qui s’en charge (${dits.pain})`);
  verifier(/Pour les briques, il faut une meule à briques/.test(dits.briques) && !/farine ← blé/.test(dits.briques), 'ce qui manque se dit, et une seule ressource est dépliée');
  // Les cases de l'aire, par ressource : une de plus, puis une de moins.
  const aire = await lire(() => { const { exterieurs } = window.jeu.session.partie.etat; return exterieurs.find((x) => /^(aire_|depot_)/.test(x.type))?.id; });
  if (aire) {
    const cases = () => lire((x) => (window.jeu.session.partie.etat.simulation.cases?.[x] ?? []).filter((c) => c === 'osier').length, aire);
    const contenu = () => lire((x) => JSON.stringify(window.jeu.session.partie.etat.simulation.stocks.find((s) => s.objetId === x)?.contenu), aire);
    await lire((x) => { const { session: s } = window.jeu; document.querySelector('.royaume .retour').click(); s.ouvrirRoyaume('Réserves', { ecran: 'entrepot', id: `objet/${x}` }); }, aire);
    await page.waitForSelector('.royaume .petites-cases');
    const avant = await contenu();
    verifier(/10 cases, \d+ libres?/.test(await texte()), `les cases se comptent (${await texte()})`);
    await photo('cases');
    await toucherCle(o, 'rangee/lieu-case/0');
    await photo('cases-donner');
    await bouton('donner/0/osier');
    verifier((await cases()) === 1 && (await contenu()) === avant, `une case pour l’osier, et rien n’a bougé (${await cases()}, ${await contenu()})`);
    // Une seule était libre : « + » ne répond plus, et la rangée « Donner une case » s'en va.
    verifier(/10 cases, aucune libre/.test(await texte()) && (await page.locator('[data-cle="entrepot/plus/cases/0/osier"]').isDisabled()) && !(await page.locator('[data-cle="rangee/lieu-case/0"]').count()), `plus de case à donner (${await texte()})`);
    await photo('cases-osier');
    await bouton('moins/cases/0/osier');
    verifier((await cases()) === 0 && (await contenu()) === avant && /10 cases, 1 libre/.test(await texte()) && !(await large()).length, `rendue, et rien n’a bougé (${await cases()}, ${await contenu()})`);
  }
  await page.locator('.royaume .retour').click();
  await o.attendre(500);
  await lire(() => window.jeu.session.ouvrirRoyaume('Gens', { ecran: 'travaux', id: 'ouvrier-0' }));
  const sa = page.locator('[data-cle="fabriquer/ouvrier-0"]');
  await sa.waitFor({ timeout: 20000 });
  await sa.evaluate((x) => x.scrollIntoView({ block: 'center' }));
  verifier((await sa.getAttribute('aria-checked')) === 'true' && !(await large()).length, 'coché, il fabrique ce qui manque');
  await photo('ses-travaux');
  await sa.click();
  await o.attendre(500);
  verifier((await sa.getAttribute('aria-checked')) === 'false' && (await lire(() => window.jeu.session.partie.etat.simulation.fabrication?.oui?.join())) === 'ouvrier-1', 'décoché, il ne fabrique plus');
  await sa.click();
  await o.attendre(500);
  verifier((await lire(() => window.jeu.session.partie.etat.simulation.fabrication?.oui?.includes('ouvrier-0'))) === true, 'recoché, il s’y remet');
  await page.locator('.royaume .retour').click();
  await t.bouton('Agir', '.outils');
  await o.attendre(500);
  await page.locator('.vie').click();
  const moi = page.locator('.carte-file [data-cle="file/fabriquer-seul"]');
  await t.deplierFile('seul');
  await moi.waitFor({ timeout: 10000 });
  await photo('ce-que-je-fais');
  verifier((await moi.getAttribute('aria-checked')) === 'false', 'le personnage du joueur, lui, attend qu’on le coche');
  await moi.click();
  await o.attendre(900);
  verifier((await lire(() => window.jeu.session.partie.etat.simulation.fabrication?.joueur)) === true, 'coché, il s’y met aussi');
  await o.contexte.close();
  // La brouette et la charrette au travail, vues de près.
  o = await paysNeuf(vue, 'entrepots-roues', undefined, roues);
  ({ page, t, lire, photo } = o);
  await t.bouton('Agir', '.outils');
  const ou = (id) => lire((x) => { const { x: a, y: b, mene, porte } = window.jeu.session.partie.etat.simulation.personnes.find((q) => q.id === x); return { x: a, y: b, avec: mene?.avec, porte }; }, id);
  for (let k = 0; k < 4; k++) { await remettre(o); await o.attendre(600); }
  for (const [id, avec, d2] of [['ouvrier-0', 'brouette', 2.6], ['ouvrier-1', 'charrette', 4.5]]) {
    const q = await ou(id);
    verifier(q.avec === avec, `${id} mène ${avec} (${q.avec})`);
    await o.autour(q, d2);
    await o.attendre(3000);
    await photo(`a-la-${avec}`);
  }
  await o.autour({ x: coin.x + 16.5, y: coin.y + 12.5 }, 3);
  await o.attendre(2000);
  await photo('brouette-posee');
  await lire(() => window.jeu.session.ouvrirRoyaume('Gens'));
  await page.waitForSelector('.royaume:visible');
  verifier(/à la brouette/.test(await texte()) && /avec la charrette/.test(await texte()), 'leurs phrases le disent');
  await o.contexte.close();
  // Confier, reprendre : depuis la fiche du transporteur.
  o = await paysNeuf(vue, 'entrepots-confier', undefined, aConfier);
  ({ page, t, lire, photo } = o);
  await t.bouton('Agir', '.outils');
  const colin = await ou('ouvrier-0');
  await o.autour(colin, 6);
  await t.derouler(await o.m(colin.x, colin.y));
  verifier(/Avec quoi porter/.test(await t.crans()), `sa fiche (${await t.crans()})`);
  await photo('sa-fiche');
  await t.entrer('Avec quoi porter');
  await o.attendre(500);
  verifier(/Fabriquer une brouette/.test(await t.crans()) && /Lui confier la charrette/.test(await t.crans()), `ce qu’on peut lui confier (${await t.crans()})`);
  await photo('avec-quoi-porter');
  if (vue === 'portrait') { await page.setViewportSize({ width: 360, height: 740 }); await o.attendre(600); await photo('avec-quoi-porter-360'); await page.setViewportSize(VUES.portrait); await o.attendre(400); }
  await t.cran('Lui confier la charrette');
  await o.attendre(600);
  const confie = () => lire(() => window.jeu.session.partie.etat.simulation.personnes.find((q) => q.id === 'ouvrier-0').confie);
  verifier((await confie())?.charrette === 'charrette-900', 'la charrette lui est confiée');
  await lire(() => window.jeu.session.recolte.ouvrirMenu({ confier: 'ouvrier-0' }));
  await o.attendre(600);
  await photo('confiee');
  if (vue === 'portrait') {
    await page.setViewportSize({ width: 360, height: 740 });
    await o.attendre(600);
    await lire(() => window.jeu.session.recolte.ouvrirMenu({ confier: 'ouvrier-0' }));
    await o.attendre(500);
    const coupes = await lire(() => [...document.querySelectorAll('.roulette .tete-crans span, .roulette .cran b')].filter((x) => x.offsetParent && x.scrollWidth > x.clientWidth + 1).map((x) => x.textContent));
    verifier(!coupes.length, `à 360 pixels, ce qu’il mène se lit en entier (${coupes.join(' | ')})`);
    await photo('confiee-360');
    await page.setViewportSize(VUES.portrait);
    await o.attendre(400);
    await lire(() => window.jeu.session.recolte.ouvrirMenu({ confier: 'ouvrier-0' }));
    await o.attendre(500);
  }
  await t.cran('Reprendre la charrette');
  await o.attendre(500);
  verifier((await confie()) && !(await confie()).charrette, 'puis reprise');
  await o.contexte.close();
  console.log(`Les quantités à garder se règlent, se remplissent et se lisent (${vue}).`);
}

let domaineFamille = null;
/** Un domaine de niveau 3 (`src/jeu/banc/domaine.ts`), quand la première famille est en chemin. */
async function preparerDomaine() {
  if (domaineFamille) return domaineFamille;
  const v = await createServer({ logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
  const [M, c, D] = await Promise.all(['/src/modele/index.ts', '/src/carte/index.ts', '/src/jeu/banc/domaine.ts'].map((x) => v.ssrLoadModule(x)));
  M.brancherCarte(c.generateur, c.climatPour);
  const d = D.domaine({ graine: 1 });
  const e = D.jusqua(d.e, (x) => D.familles(x).some((f) => f.etape === 'arrive' && f.trajet.fin - x.simulation.pas < 95 && f.trajet.fin - x.simulation.pas > 30));
  await v.close();
  return (domaineFamille = { pre: d.pre, maison: d.maison, vide: d.vide, o: d.o, texte: JSON.stringify({ nom: 'Le domaine', partie: M.serialiser(e) }) });
}
/** Une terre peinte à vendre : la question avant de vendre, puis le rachat, sur leur petite carte et dans Voisins. */
async function vendreTerre(vue) {
  const v = await createServer({ logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
  const [M, c, D, S, F] = await Promise.all(['/src/modele/index.ts', '/src/carte/index.ts', '/src/jeu/banc/domaine.ts', '/src/simulation/index.ts', '/src/jeu/banc/ferme.ts'].map((x) => v.ssrLoadModule(x)));
  M.brancherCarte(c.generateur, c.climatPour);
  const d = D.domaine({ graine: 1 });
  const ok = (r) => { if (!r.ok) throw new Error(r.raison); return r.etat; };
  const texte = (nom, e) => JSON.stringify({ nom, partie: M.serialiser(e) });
  let e = D.quandIlsAttendent(d.e);
  e = F.avecSim(e, { familles: { ...e.simulation.familles, familles: D.familles(e).map((f) => ({ ...f, bourse: 420 })) } });
  // Un L : la maison va dans le grand côté, le petit bout est à leur jardin.
  const cases = [];
  for (let y = 0; y < 14; y++) for (let x = 0; x < (y < 6 ? 15 : 9); x++) cases.push({ x: d.pre.x + x, y: d.pre.y + 1 + y });
  e = ok(S.peindreTerre(e, { sorte: 'vendre', cases }));
  const id = D.familles(e)[0].id;
  const chez = D.jusqua(ok(S.accepterFamille(e, id)), (x) => !!D.familles(x)[0].compte && x.horloge.heure > 10 && x.horloge.heure < 12, 24 * 40);
  const textes = [texte('À vendre', e), texte('Vendue', chez)];
  await v.close();
  let o = await paysNeuf(vue, 'vendreterre', undefined, textes[0]);
  let { page, lire, photo } = o;
  const carte = async () => (await page.locator('.carte-famille').innerText()).replace(/\s+/g, ' ');
  const f = () => lire(() => window.jeu.session.partie.etat.simulation.familles.familles[0]);
  const ouvrir = async () => { await lire((x) => { const { session: q } = window.jeu; q.partie.reglerVitesse(0); q.changerOutil('agir'); q.familles.ouvrir(x); }, id); await page.waitForSelector('.carte-famille:visible', { timeout: 8000 }); await o.attendre(900); };
  await ouvrir();
  await taper(o, '.carte-famille [data-cle="voir-terre"]');
  await o.attendre(1200);
  verifier(/Ils veulent acheter ta terre Conseillé : \d+ pièces.*Chances : \d+ %/.test(await carte()), `ils la demandent (${await carte()})`);
  await photo('ils-la-demandent');
  await taper(o, '.carte-famille [data-cle="accepter"]');
  await page.waitForSelector('.carte-famille [data-cle="question/oui"]', { timeout: 5000 });
  verifier(/Vendre cette terre \? Pour \d+ pièces\. S’ils acceptent, elle ne sera plus à toi/.test(await carte()) && (await f()).etape === 'attend', `« Accepter » demande « Oui » (${await carte()})`);
  await photo('vendre');
  await o.attendre(700);
  await taper(o, '.carte-famille [data-cle="question/oui"]');
  await o.attendre(500);
  verifier((await f()).terre?.facon === 'vendue', 'la terre est vendue');
  await o.contexte.close();
  o = await paysNeuf(vue, 'vendreterre-rachat', undefined, textes[1]);
  ({ page, lire, photo } = o);
  await o.autour({ x: d.pre.x + 7, y: d.pre.y + 9 }, 10);
  await o.attendre(1500);
  await photo('chez-eux');
  await ouvrir();
  await taper(o, '.carte-famille .infos-gens');
  await o.attendre(600);
  await photo('le-i');
  await taper(o, '.carte-famille [data-cle="racheter-terre"]');
  await o.attendre(500);
  verifier(/Racheter leur terre Conseillé : .*Chances : \d+ %/.test(await carte()), `le prix conseillé (${await carte()})`);
  await photo('racheter');
  // Le doigt tenu fait défiler le prix, même si la petite carte ne se redessine pas dessous.
  const prixDit = () => lire(() => Number(document.querySelector('.carte-famille [data-cle="prix/champ"]').value));
  const tenuDe = await prixDit();
  // Au doigt, et non à la souris : elle ferait paraître les raccourcis du clavier, et la carte bougerait dessous.
  const doigt = (sorte) => lire((t) => document.querySelector('.carte-famille [data-cle="prix/moins"]').dispatchEvent(new PointerEvent(t, { bubbles: true, pointerType: 'touch', pointerId: 7, isPrimary: true })), sorte);
  await doigt('pointerdown');
  await o.attendre(1500);
  const pendant = await prixDit();
  await doigt('pointerup');
  await o.attendre(300);
  verifier(pendant < tenuDe - 200 && Math.abs((await prixDit()) - pendant) <= 100, `le doigt tenu fait défiler le prix (${tenuDe}, ${pendant}, ${await prixDit()})`);
  await taper(o, '.carte-famille [data-cle="prix/moins"]');
  await o.attendre(300);
  await taper(o, '.carte-famille [data-cle="rachat/oui"]');
  await o.attendre(900);
  await photo('racheter-oui');
  await taper(o, '.carte-famille [data-cle="question/non"]');
  await o.attendre(300);
  await lire(() => window.jeu.session.familles.fermer());
  await o.t.bouton('Royaume', '.outils');
  await versPage(o, 'Gens', 'Voisins');
  await lire((x) => document.querySelector(`[data-cle="famille-fiche/${x}"]`)?.click(), id);
  await o.attendre(600);
  await lire((x) => document.querySelector(`[data-cle="sa-terre/${x}"]`)?.click(), id);
  await o.attendre(400);
  await lire((x) => document.querySelector(`[data-cle="racheter-terre/${x}"]`)?.click(), id);
  await o.attendre(700);
  await lire((x) => document.querySelector(`[data-cle="racheter-terre/${x}"]`)?.scrollIntoView({ block: 'center' }), id);
  await photo('voisins');
  await lire((x) => document.querySelector(`[data-cle="oui/racheter-terre/${x}"]`)?.click(), id);
  await o.attendre(600);
  verifier((await f()).terre?.facon === 'maison' && (await f()).etape === 'installee', 'rachetée : ils restent, et louent');
  await lire((x) => document.querySelector(`[data-cle="changer-loyer/${x}"]`)?.scrollIntoView({ block: 'center' }), id);
  await o.attendre(400);
  await photo('voisins-loyer');
  await page.keyboard.press('Escape');
  await o.attendre(500);
  await lire(() => window.jeu.session.fermerTiroir?.());
  await ouvrir();
  await taper(o, '.carte-famille .infos-gens');
  await o.attendre(600);
  await taper(o, '.carte-famille [data-cle="changer-loyer"]');
  await o.attendre(400);
  await taper(o, '.carte-famille [data-cle="prix/plus"]');
  await o.attendre(400);
  await photo('loyer');
  await taper(o, '.carte-famille [data-cle="loyer/oui"]');
  await o.attendre(500);
  verifier(/refusent, ils partent à la fin de la saison, et ton estime baisse de 9/.test(await carte()), `monter le loyer demande « Oui » (${await carte()})`);
  await o.contexte.close();
  console.log(`Une terre se vend, puis se rachète (${vue}).`);
}
/** Une famille se présente : sa petite carte, sa parcelle tracée au doigt, la maison qu'elle bâtit elle-même, la page rechargée en plein chantier, puis sa journée, caméra à la suite. */
async function installer(vue) {
  const d = await preparerDomaine();
  const o = await paysNeuf(vue, 'installer', undefined, d.texte);
  const { page, t, lire, photo } = o;
  const f = () => lire(() => window.jeu.session.partie.etat.simulation.familles.familles[0]);
  const trie = (x) => JSON.stringify(x, (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
  const carte = async () => (await page.locator('.carte-famille').innerText()).replace(/\s+/g, ' ');
  const vitesse = (v) => lire((x) => window.jeu.session.partie.reglerVitesse(x), v);
  const pere = () => lire(() => window.jeu.session.familles.lire(window.jeu.session.partie.etat.simulation.familles.familles[0].id).ou);
  await vitesse(0);
  await o.autour(await pere(), 7);
  await o.attendre(2500);
  await photo('ils-arrivent');
  await vitesse(5);
  verifier(await o.passer(4, () => window.jeu.session.partie.etat.simulation.familles.familles[0].etape === 'attend'), 'la famille est arrivée');
  await page.waitForFunction(() => window.jeu.session.partie.etat.horloge.vitesse === 1, null, { timeout: 8000 });
  await page.waitForFunction(() => { const b = document.querySelector('.annonce-visiteur'); return b && !b.hidden && /cherchent une terre/.test(b.textContent); }, null, { timeout: 15000 });
  await photo('annonce');
  await taper(o, '.annonce-visiteur');
  await page.waitForSelector('.carte-famille:visible', { timeout: 8000 });
  await o.attendre(1500);
  verifier(/Ils veulent une terre .*Peins une zone à louer ou à vendre : ils la regarderont\. Encore \d+ jours? Refuser Peindre/.test(await carte()) && /\d+ m² Voulus \d+ Paieraient$/.test(await carte()) && /(enfants?|Sans enfant) \d+ \S+ /.test(await carte()), `la demande dit tout (${await carte()})`);
  verifier(/attendent ta réponse/.test(await page.locator('.carte-famille').getAttribute('aria-label')), 'la phrase entière reste à la voix');
  await photo('demande');
  // « Refuser » : ils partiraient pour de bon, la question d'abord ; « Non » la retire.
  await taper(o, '.carte-famille [data-cle="refuser"]');
  await page.waitForSelector('.carte-famille [data-cle="question/oui"]', { timeout: 5000 });
  verifier(/Refuser les \S+ \? Ils reprennent la route aussitôt/.test(await carte()) && (await f()).etape === 'attend', `« Refuser » demande « Oui » (${await carte()})`);
  await photo('refuser');
  await taper(o, '.carte-famille [data-cle="question/non"]');
  await page.waitForSelector('.carte-famille [data-cle="question/oui"]', { state: 'detached', timeout: 5000 });
  await taper(o, '.carte-famille .infos-gens');
  await o.attendre(700);
  await taper(o, '.carte-famille [data-cle="pli/famille"]');
  await o.attendre(500);
  verifier(/, \d+ ans/.test(await carte()) && /Leurs goûts/.test(await carte()), `le « i » montre les membres (${await carte()})`);
  await photo('qui-sont-ils');
  // On ferme, et l'on retouche l'homme : la carte revient.
  await fermerCarte(o);
  verifier(!(await page.locator('.carte-famille').isVisible()), 'elle se ferme');
  const p = await pere();
  await o.autour(p, 6);
  await t.toucher(await o.m(p.x, p.y));
  await page.waitForSelector('.carte-famille:visible', { timeout: 8000 });
  // Une zone à louer, peinte au doigt depuis Construire, puis son loyer.
  const pere0 = (await f()).id;
  await taper(o, '.carte-famille [data-cle="choisir-ou"]');
  await page.waitForSelector('.fort-k:visible', { timeout: 8000 });
  await o.attendre(1200);
  await photo('a-louer');
  await taper(o, '.fort-k');
  await page.waitForSelector('.dictee:visible', { timeout: 8000 });
  verifier(await lire(() => window.jeu.session.partie.etat.horloge.vitesse === 0), 'le temps attend pendant qu’on peint');
  const { pre } = d;
  const a = { x: pre.x + 3, y: pre.y + 2 };
  const milieuP = { x: a.x + 6.5, y: a.y + 6.5 };
  const dictee = async () => (await page.locator('.dictee').innerText()).replace(/\s+/g, ' ');
  await o.autour(milieuP, 11);
  for (const y of [2.5, 6, 9.5]) await o.peindre({ x: a.x + 2.2, y: a.y + y }, { x: a.x + 10.8, y: a.y + y });
  verifier(/Zone à louer, \d+ m²/.test(await dictee()), `la zone est peinte (${await dictee()})`);
  await photo('zone-peinte');
  await t.bouton('Le loyer', '.dictee');
  await o.attendre(500);
  verifier(/Conseillé : \d+ pièces\. Payé dès paysan libre/.test(await dictee()), `le loyer conseillé (${await dictee()})`);
  const loyer = () => lire(() => window.jeu.session.dictee.terre.prix.valeur);
  const conseille = await loyer();
  await taper(o, '.dictee [data-cle="prix/plus"]');
  await o.attendre(300);
  verifier((await loyer()) > conseille, 'le compteur monte');
  await photo('le-loyer');
  await t.bouton('Garder', '.dictee');
  await o.attendre(800);
  await photo('a-louer-libre');
  await lire((id) => { const { session: q } = window.jeu; q.changerOutil('agir'); q.familles.ouvrir(id); }, pere0);
  await page.waitForSelector('.carte-famille:visible', { timeout: 8000 });
  await o.attendre(1000);
  verifier(/Ils veulent louer ta terre Conseillé : .*Chances : \d+ % .*Refuser Proposer/.test(await carte()), `ils la demandent (${await carte()})`);
  await photo('ils-la-demandent');
  await taper(o, '.carte-famille [data-cle="accepter"]');
  await o.attendre(500);
  verifier((await f()).etape === 'emmenage' && (await f()).terre.facon === 'loue', 'ils y vont');
  await vitesse(1);
  verifier(await o.passer(8, () => window.jeu.session.partie.etat.simulation.familles.familles[0].etape === 'bati'), 'ils y sont');
  verifier(await o.passer(30, () => { const { horloge: k } = window.jeu.session.partie.etat; return k.heure > 9 && k.heure < 11 && window.jeu.session.partie.etat.simulation.familles.familles[0].chantier.fait > 1; }), 'ils commencent');
  await vitesse(0);
  await o.attendre(3500);
  await photo('piquets');
  await vitesse(1);
  await o.passer(12, () => window.jeu.session.partie.etat.horloge.heure > 21.8);
  await vitesse(0);
  await o.attendre(2500);
  await photo('sous-la-toile');
  // La page se ferme en plein chantier, et rouvre.
  await vitesse(1);
  verifier(await o.passer(24 * 6, () => { const x = window.jeu.session.partie.etat; const { fait, maison } = x.simulation.familles.familles[0].chantier; return fait > maison * 0.4 && x.horloge.heure > 14 && x.horloge.heure < 16; }), 'les murs montent');
  await vitesse(0);
  await o.attendre(3500);
  await photo('les-murs');
  const avant = trie(await f());
  await o.recharger();
  verifier(trie(await f()) === avant, 'la page rouverte retrouve la famille et son chantier, tels quels');
  await o.autour(milieuP, 9);
  await o.attendre(3500);
  await photo('rouvert-en-plein-chantier');
  await vitesse(1);
  verifier(await o.passer(24 * 6, () => { const x = window.jeu.session.partie.etat; const { fait, maison } = x.simulation.familles.familles[0].chantier; return fait > maison * 0.76 && x.horloge.heure > 9 && x.horloge.heure < 11; }), 'le toit se couvre');
  await vitesse(0);
  await o.attendre(3500);
  await photo('le-toit');
  await vitesse(1);
  verifier(await o.passer(24 * 14, () => { const x = window.jeu.session.partie.etat; return x.simulation.familles.familles[0].etape === 'installee' && x.horloge.heure > 9.5 && x.horloge.heure < 11; }), 'ils sont installés');
  await vitesse(0);
  await o.autour(milieuP, 9);
  await o.attendre(4500);
  await photo('installes');
  // Sa petite carte, son toit, puis la caméra qui le suit toute une journée.
  const parcelle = (await f()).terre.parcelle;
  await t.toucher(await o.m(parcelle.x + 0.6, parcelle.y + parcelle.h - 0.6));
  await page.waitForSelector('.carte-famille:visible', { timeout: 8000 });
  verifier(/\d+ m² Louée/.test(await carte()) && /(Loyer|Loyer\/an) Donner Suivre Toit Nommer Leur maison Sans nom$/.test(await carte()) && /Contents|Ça va|Malheureux/.test(await carte()) && / j( \+)? Vivres/.test(await carte()), `la fiche de ces voisins (${await carte()})`);
  await photo('leur-carte');
  await taper(o, '.carte-famille [data-cle="toit"]');
  await o.attendre(4000);
  await photo('toit-ouvert');
  await taper(o, '.carte-famille [data-cle="suivre"]');
  await o.attendre(800);
  const chef = (await f()).membres[0].id;
  const auMilieu = () => lire((id) => { const { session: s } = window.jeu; const g = s.familles.lire(s.partie.etat.simulation.familles.familles[0].id).ou; const q = s.camera.versEcran(g); const z = s.camera.zone; return s.familles.suivi === id && Math.hypot(q.x - (z.x0 + z.x1) / 2, q.y - (z.y0 + z.y1) / 2) < 60; }, chef);
  const vus = new Set();
  for (const [nom, heure] of [['midi', 12.6], ['apres-midi', 15], ['soir', 19.4], ['nuit', 22.5], ['matin', 6.6], ['ouvrage', 9]]) {
    await vitesse(1);
    verifier(await o.passer(24, `() => Math.abs(window.jeu.session.partie.etat.horloge.heure - ${heure}) < 0.4`), `il est ${heure} h`);
    await vitesse(0);
    await o.attendre(3000);
    verifier(await auMilieu(), `la caméra le suit (${nom})`);
    vus.add(await lire(() => { const { session: s } = window.jeu; return s.familles.lire(s.partie.etat.simulation.familles.familles[0].id).membres[0].fait; }));
    await photo(`journee-${nom}`);
  }
  verifier(vus.size >= 4, `il fait plusieurs choses dans sa journée (${[...vus].join(', ')})`);
  // Le Royaume, rubrique Gens.
  await t.bouton('Royaume', '.outils');
  await versPage(o, 'Gens', 'Voisins');
  await o.attendre(600);
  verifier(/Sur tes terres : 1 sur/.test((await page.locator('.royaume').innerText()).replace(/\s+/g, ' ')), 'la page Voisins les montre');
  await photo('page-familles');
  await page.locator('[data-cle^="famille-fiche/"]').first().click();
  verifier(/Bonheur : .*Bourse.*Vivres.*Terre Louée.*Loyer.*Famille/.test((await page.locator('.royaume').innerText()).replace(/\s+/g, ' ')), 'et leur fiche, dessous');
  await photo('page-familles-fiche');
  await o.contexte.close();
  console.log(`Une famille se présente, reçoit sa terre, bâtit et vit sa journée (${vue}).`);
}

let villages = null;
/** Une famille chez elle, paysan libre, un four à pain dans la maison vide, le matin d'un jour de loyer (`src/jeu/banc/village.ts`). */
async function preparerVillage() {
  if (villages) return villages;
  const v = await createServer({ logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
  const [M, c, S, D, F, V] = await Promise.all(['/src/modele/index.ts', '/src/carte/index.ts', '/src/simulation/index.ts', '/src/jeu/banc/domaine.ts', '/src/jeu/banc/ferme.ts', '/src/jeu/banc/village.ts'].map((x) => v.ssrLoadModule(x)));
  M.brancherCarte(c.generateur, c.climatPour);
  const d = D.domaine();
  let e = V.auDebutDe(V.unVillage(), 'ordinaire');
  for (let x = 27; x < 32 && !e.meubles.some((m) => m.type === 'four_pain'); x += 0.25) for (const y of [3, 5.8]) { const r = M.poserMeuble(e, { type: 'four_pain', point: { x: d.o.x + x, y: d.o.y + y }, angle: 0 }); if (r.ok && r.etat.meubles.at(-1).maisonId === d.vide) { e = F.batiTout(r.etat); break; } }
  e = F.donner(e, 'legumes', 200, { x: d.o.x + 12, y: d.o.y + 10 });
  e = F.donner(F.donner(e, 'paille', 40, { x: d.o.x + 13, y: d.o.y + 9 }), 'bois', 80, { x: d.o.x + 14, y: d.o.y + 9 });
  e = D.jusqua(e, (x) => D.familles(x)[0].compte.verse === Math.floor(x.horloge.jour) && x.horloge.heure > 7 && x.horloge.heure < 9, 24 * 14);
  // Le voilà en chemin, son sac sur l'épaule.
  e = D.jusqua(e, (x) => S.gens(x).some((g) => g.famille && g.dessin.objetPorte === 'sac'), 6, 0.02);
  e = S.avancer(e, 0.08);
  await v.close();
  return (villages = { pre: d.pre, o: d.o, puits: d.puits, texte: JSON.stringify({ nom: 'Le village', partie: M.serialiser(e) }) });
}
let marches = null;
/** Six familles un jour de courses, un ouvrier à la solde ; et les mêmes au bout d'un, quatre et dix ans. */
async function preparerMarche() {
  if (marches) return marches;
  const v = await createServer({ logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
  const [M, c, S, D, F, V] = await Promise.all(['/src/modele/index.ts', '/src/carte/index.ts', '/src/simulation/index.ts', '/src/jeu/banc/domaine.ts', '/src/jeu/banc/ferme.ts', '/src/jeu/banc/village.ts'].map((x) => v.ssrLoadModule(x)));
  M.brancherCarte(c.generateur, c.climatPour);
  const d = D.domaine();
  const seuls = (e) => ({ ...e, simulation: { ...e.simulation, familles: { ...e.simulation.familles, prochaine: Number.MAX_SAFE_INTEGER } } });
  let e = seuls(V.auDebutDe(V.unVillage(6), 'ordinaire'));
  const texte = (x) => JSON.stringify({ nom: 'Le marché', partie: M.serialiser(x) });
  const ans = {};
  let q = e;
  for (let a = 1; a <= 10; a++) { for (let j = 0; j < 48; j++) q = S.avancer(q, 24); if ([1, 4, 10].includes(a)) ans[a] = texte(D.jusqua(q, (x) => x.horloge.heure > 13 && x.horloge.heure < 15, 48)); }
  e = { ...e, simulation: { ...e.simulation, pieces: 3000 } };
  e = F.donner(F.donner(F.donner(e, 'pain', 150, { x: d.o.x + 12, y: d.o.y + 10 }), 'planches', 12, { x: d.o.x + 13, y: d.o.y + 9 }), 'laine', 6, { x: d.o.x + 14, y: d.o.y + 9 });
  e = F.engager(e, 'paysan', { x: d.o.x + 10, y: d.o.y + 8 });
  e = D.jusqua(e, (x) => S.lireAuVillage(x).bras?.etape === 'demande' && x.horloge.heure > 9 && x.horloge.heure < 12, 24 * 30);
  // Trois heures avant que quelqu'un parte faire ses courses.
  const part = (x) => S.gens(x).some((g) => g.famille && g.phrase === 'Fait ses courses');
  let [courses, plusTard] = [e, S.avancer(e, 3)];
  while (!part(plusTard)) [courses, plusTard] = [S.avancer(courses, 0.1), S.avancer(plusTard, 0.1)];
  // Les ateliers du village, bâtis et garnis : le moulin à eau contre un canal, le moulin à vent loin des arbres.
  const V2 = await v.ssrLoadModule('/src/modele/monde.ts');
  const at = { x: d.o.x + 14, y: d.o.y + 36 };
  let g = D.jusqua(V.auDebutDe(V.unVillage(), 'ordinaire'), (x) => x.horloge.heure > 13 && x.horloge.heure < 15, 48);
  const arbres = V2.sauvagesPres(g, { x0: at.x - 30, y0: at.y - 24, x1: at.x + 30, y1: at.y + 24 }).map((x) => ({ id: x.id }));
  g = { ...g, carte: { ...g.carte, sauvages: [...g.carte.sauvages.filter((x) => !arbres.some((y) => y.id === x.id)), ...arbres] }, exterieurs: g.exterieurs.filter((x) => Math.hypot(x.x - at.x, x.y - at.y) > 24) };
  const poses = {};
  for (const [type, dx, dy] of [['moulin_vent', -6, 0], ['moulin_eau', 3, 0], ['four_banal', -13, 4], ['four_potier', -8, 8]]) {
    for (let r = 0; r < 14 && !poses[type]; r++) for (let k = 0; k < 24 && !poses[type]; k++) { const a = (k * Math.PI) / 12; const q = { x: at.x + dx + r * Math.cos(a), y: at.y + dy + r * Math.sin(a) }; const y = M.poserExterieur(g, { type, point: q, angle: 0 }); if (y.ok) { g = y.etat; poses[type] = q; } }
  }
  const eau = poses.moulin_eau;
  g = { ...g, simulation: { ...g.simulation, terrassement: { canaux: Array.from({ length: 18 }, (_, i) => ({ x: Math.floor(eau.x + 2.2) + (i % 2), y: Math.floor(eau.y) - 4 + Math.floor(i / 2), depuis: 0 })), fosses: [], remblais: [], projets: [], deblais: 0 } } };
  g = F.batiTout(g);
  for (const [r, n] of [['ble', 60], ['farine', 6], ['argile', 20], ['bois', 40]]) g = F.donner(g, r, n, { x: at.x, y: at.y + 6 });
  for (const [type, recette] of [['moulin_eau', 'farine_eau'], ['moulin_vent', 'farine_vent'], ['four_banal', 'pain'], ['four_potier', 'poterie']]) { const y = S.lancerFournee(g, { objetId: g.exterieurs.find((x) => x.type === type).id, recette }); if (!y.ok) throw new Error(`${type} : ${y.raison}`); g = y.etat; }
  g = { ...g, simulation: { ...g.simulation, fours: { ...g.simulation.fours, fournees: g.simulation.fours.fournees.map((x) => ({ ...x, etape: 'cuire', allume: g.simulation.pas, apporte: {}, fait: 0 })) } } };
  await v.close();
  return (marches = { ateliers: { texte: texte(g), poses, at }, o: d.o, texte: texte(e), courses: texte(courses), ans });
}
/** L'argent au village : un ouvrier demandé, acheter, vendre à son prix, commander, offrir, renvoyer ; puis les maisons au bout de dix ans. */
async function marche(vue) {
  const d = await preparerMarche();
  let o = await paysNeuf(vue, 'marche', undefined, d.texte);
  let { page, t, lire, photo } = o;
  const sim = () => lire(() => window.jeu.session.partie.etat.simulation);
  const village = async () => (await sim()).familles.village;
  const carte = async () => (await page.locator('.carte-famille').innerText()).replace(/\s+/g, ' ');
  const royaume = async () => (await page.locator('.royaume').innerText()).replace(/\s+/g, ' ');
  const pause = (v = 0) => lire((x) => window.jeu.session.partie.reglerVitesse(x), v);
  // La page se refait de temps en temps : on fait défiler d'un seul geste, puis on touche.
  const cle = async (c) => { const q = `.royaume [data-cle="${c}"]`; await page.waitForSelector(q, { timeout: 15000 }); await lire((x) => document.querySelector(x).scrollIntoView({ block: 'center' }), q); await o.attendre(250); await taper(o, q); await o.attendre(450); };
  // En Construire, quelqu'un d'une famille ne répond pas non plus.
  await pause();
  const voisin = await lire(() => {
    const { session: s } = window.jeu;
    const { maisons } = s.partie.etat;
    s.camera.zoomer({ x: 200, y: 300 }, 4);
    for (const h of maisons) for (let r = 0; r < 30; r += 0.7) for (let a = 0; a < 6.28; a += 0.7 / (r + 0.7)) { const p = { x: h.x + r * Math.cos(a), y: h.y + r * Math.sin(a) }; const g = s.familles.passantSous(p); if (g && g.lieu !== 'dedans') return { x: g.x, y: g.y }; }
    return null;
  });
  verifier(voisin, 'un voisin est dehors');
  await sourdEnConstruire(o, 'un voisin', voisin, true);
  await photo('voisin-ne-repond-pas');
  await t.bouton('Agir', '.outils');
  await pause(1);
  await page.waitForFunction(() => { const b = document.querySelector('.annonce-visiteur'); return b && !b.hidden && /voudraient un de tes ouvriers/.test(b.textContent); }, null, { timeout: 20000 });
  await pause();
  await photo('ils-demandent-un-ouvrier');
  await taper(o, '.annonce-visiteur');
  await page.waitForSelector('.carte-famille:visible', { timeout: 8000 });
  await o.attendre(2500);
  verifier(/Ils veulent \S+ \d+ jours Contre \d+ pièces Refuser Accepter/.test(await carte()), `la famille demande avant d’engager (${await carte()})`);
  await photo('leur-demande');
  const avant = (await sim()).pieces;
  const { bras } = await village();
  await taper(o, '.carte-famille [data-cle="bras/oui"]');
  await o.attendre(700);
  verifier((await sim()).pieces === avant + bras.prix && (await village()).bras.etape === 'la', 'il part chez eux, et tu es payé');
  // Leur argent, leur maison, un cadeau.
  await taper(o, '.carte-famille .infos-gens');
  await o.attendre(600);
  await taper(o, '.carte-famille [data-cle="pli/argent"]');
  await o.attendre(500);
  verifier(/Gagné en un an [\d ]+ Dépensé en un an [\d ]+ Dernier loyer/.test(await carte()) && /Leur maison, niveau \d+/.test(await carte()) && /à leur goût|Il te faut/.test(await carte()), `le « i » dit leur argent et leur maison (${await carte()})`);
  await page.locator('.carte-famille .corps-gens').evaluate((x) => { x.scrollTop = 9999; });
  await photo('leur-argent');
  await fermerCarte(o);
  // Commerce, Au village.
  await t.bouton('Royaume', '.outils');
  await versPage(o, 'Argent', 'Commerce');
  await o.attendre(400);
  await cle('commerce/village');
  verifier(/Pain, chez les/.test(await royaume()) && /(bon marché|prix ordinaire|un peu cher|cher)/.test(await royaume()), `qui vend quoi, à quel prix (${(await royaume()).slice(0, 300)})`);
  verifier(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelectorAll('.royaume .argent-r .ligne-r').length > 0 && [...document.querySelectorAll('.royaume .argent-r .ligne-r')].every((x) => x.scrollWidth <= x.clientWidth + 1)), 'rien ne dépasse de l’écran');
  await photo('au-village');
  const pain = await lire(() => { const { familles } = window.jeu.session.partie.etat.simulation.familles; return familles.find((f) => f.metier === 'boulanger').id; });
  const boutons = await lire((x) => [...document.querySelectorAll('.royaume [data-cle]')].map((q) => q.dataset.cle).filter((q) => q.startsWith(`village/${x}/pain`)), pain);
  for (let i = 0; i < 3; i++) await cle(boutons.at(-1));
  const p1 = (await sim()).pieces;
  await cle(`village/acheter/${pain}/pain`);
  verifier((await sim()).pieces < p1, 'le pain est payé');
  await photo('achete');
  await cle('volet/vendre');
  await cle('etal/pain/Bas');
  verifier((await village()).etal?.pain?.prix === 0.8 && /Moins cher que le voisin/.test(await royaume()), `son pain est à vendre (${(await royaume()).slice(0, 400)})`);
  await photo('leur-vendre');
  await cle('volet/commander');
  const p2 = (await sim()).pieces;
  await photo('a-commander');
  await cle(await page.locator('.royaume [data-cle^="commander/"]:enabled').first().getAttribute('data-cle'));
  verifier((await sim()).pieces < p2 && /Chez les .*, prêt dans \d+ jour/.test(await royaume()), `la table est commandée (${(await royaume()).slice(0, 300)})`);
  await photo('commande');
  // Les mêmes choses, dans n'importe quel ordre.
  const plat = (x) => JSON.stringify(x, (_k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
  const garde = plat(await village());
  await taper(o, '.royaume .retour');
  await o.recharger();
  verifier(plat(await village()) === garde, 'tout revient après rechargement');
  // Renvoyer : une question d'abord.
  const loue = await lire(() => window.jeu.session.partie.etat.simulation.familles.familles.at(-1).id);
  await lire((id) => window.jeu.session.familles.ouvrir(id, true), loue);
  await page.waitForSelector('.carte-famille:visible', { timeout: 8000 });
  await o.attendre(700);
  await page.locator('.carte-famille [data-cle="renvoyer"]').click();
  await page.waitForSelector('.carte-famille [data-cle="question/oui"]', { timeout: 8000 });
  await o.attendre(600);
  await photo('renvoyer-question');
  verifier(/^Renvoyer cette famille \? Ton estime baisse de 9, et ils peuvent abîmer la maison Non Oui$/.test((await page.locator('.carte-famille .encadre-gens').innerText()).replace(/\s+/g, ' ')) && /douze jours/.test(await page.locator('.carte-famille [data-cle="question/oui"]').getAttribute('aria-label')) && !(await page.locator('.dialogue').count()), 'la question se pose dans la carte');
  await page.locator('.carte-famille [data-cle="question/oui"]').click();
  await o.attendre(800);
  verifier((await lire((id) => window.jeu.session.partie.etat.simulation.familles.familles.find((f) => f.id === id).compte.part?.cause, loue)) === 'renvoi', 'ils ont douze jours');
  await photo('renvoyes');
  await o.contexte.close();
  // Une femme fait ses courses chez un voisin.
  o = await paysNeuf(vue, 'marche-courses', undefined, d.courses);
  ({ page, t, lire, photo } = o);
  await pause(5);
  await page.waitForFunction(() => { const { session: s } = window.jeu; return s.partie.etat.simulation.familles.familles.some((f) => s.familles.lire(f.id)?.membres.some((m) => m.fait === 'Fait ses courses')); }, null, { timeout: 90000, polling: 200 });
  await pause();
  const elle = await lire(() => { const { session: s } = window.jeu; for (const f of s.partie.etat.simulation.familles.familles) { const v = s.familles.lire(f.id); if (v.membres.some((m) => m.fait === 'Fait ses courses')) return v.ou && f.chemins.courses[Math.floor(f.chemins.courses.length / 2)]; } return null; });
  verifier(!!elle, 'quelqu’un fait ses courses');
  await o.autour(elle, 7);
  await o.attendre(3000);
  await photo('les-courses');
  await o.contexte.close();
  // Les moulins et les fours au travail ; la fiche du moulin.
  o = await paysNeuf(vue, 'marche-ateliers', undefined, d.ateliers.texte);
  ({ page, t, lire, photo } = o);
  await pause();
  await o.autour(d.ateliers.at, 13);
  await o.attendre(4000);
  await photo('moulins-et-fours');
  await o.autour(d.ateliers.poses.moulin_eau, 5);
  await o.attendre(3000);
  await photo('moulin-a-eau');
  await t.bouton('Agir', '.outils');
  const moulin = d.ateliers.poses.moulin_vent;
  await o.autour(moulin, 6);
  await o.attendre(1500);
  // Tenir le doigt (ou le clic droit), puis un simple toucher : la même fenêtre, celle d'un atelier.
  const fiche = async (quoi) => { const x = (await page.locator('.atelier').innerText()).replace(/\s+/g, ' '); verifier(/Moulin à vent/i.test(x) && /Se fait tout seul \d+ h/.test(x), `${quoi}, la fenêtre du moulin (${x.slice(0, 400)})`); };
  await tenirAtelier(o, moulin);
  await fiche('doigt tenu');
  await photo('moulin-a-vent');
  await lire(() => { const { session: s } = window.jeu; s.tiroir = null; s.version++; });
  await page.locator('.atelier').waitFor({ state: 'hidden', timeout: 5000 });
  await o.attendre(600);
  await ouvrirAtelier(o, moulin);
  await fiche('simple toucher');
  await o.contexte.close();
  // Leurs maisons au bout d'un, quatre et dix ans.
  for (const [an, texte] of Object.entries(d.ans)) {
    o = await paysNeuf(vue, `marche-an-${an}`, undefined, texte);
    ({ page, t, lire, photo } = o);
    await pause();
    const p = await lire(() => { const l = window.jeu.session.partie.etat.simulation.familles.familles.filter((f) => f.maison).map((f) => f.terre.parcelle); return { x: (Math.min(...l.map((q) => q.x)) + Math.max(...l.map((q) => q.x + q.l))) / 2, y: (Math.min(...l.map((q) => q.y)) + Math.max(...l.map((q) => q.y + q.h))) / 2 }; });
    await o.autour(p, 20);
    await o.attendre(4000);
    await photo('le-village');
    const id = await lire(() => { const { session: s } = window.jeu; const l = s.partie.etat.simulation.familles.familles.filter((f) => f.maison).sort((a, b) => b.maison.pieces.length - a.maison.pieces.length || (b.meubles.length - a.meubles.length)); const h = l[0].maison; if (!s.toits.has(h.id)) s.basculerToitDe(h.id); return l[0].id; });
    const q = await lire((x) => { const f = window.jeu.session.partie.etat.simulation.familles.familles.find((y) => y.id === x).terre.parcelle; return { x: f.x + f.l / 2, y: f.y + f.h / 2 }; }, id);
    await o.autour(q, 6);
    await o.attendre(4000);
    await photo('une-maison-ouverte');
    await o.contexte.close();
  }
}
let dettes = null;
/** Des parties prêtes pour les prêts : de quoi mettre en garantie, une famille qui a faim, un banquier ; la même six jours avant de rendre ; un ouvrier qui voudrait fonder une famille ; un moulin à poser. */
async function preparerPrets() {
  if (dettes) return dettes;
  const v = await createServer({ logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
  const [M, c, S, D, F, V] = await Promise.all(['/src/modele/index.ts', '/src/carte/index.ts', '/src/simulation/index.ts', '/src/jeu/banc/domaine.ts', '/src/jeu/banc/ferme.ts', '/src/jeu/banc/village.ts'].map((x) => v.ssrLoadModule(x)));
  M.brancherCarte(c.generateur, c.climatPour);
  const d = D.domaine();
  const texte = (x) => JSON.stringify({ nom: 'Les prêts', partie: M.serialiser(x) });
  const sim = (e, s) => ({ ...e, simulation: { ...e.simulation, ...s } });
  let e = V.auRang(V.auDebutDe(V.unVillage(6), 'ordinaire'), 4, 16);
  const l = D.familles(e);
  e = sim(e, { familles: { ...e.simulation.familles, prochaine: Number.MAX_SAFE_INTEGER, familles: l.map((f, i) => (i === 5 ? { ...f, metier: 'banquier' } : f)) } });
  const maison = e.maisons[0];
  for (const type of ['armoire', 'table_bois']) { let fait = false; for (let y = 0.6; y < 8 && !fait; y += 0.3) for (let x = 0.6; x < 8 && !fait; x += 0.3) { const r = M.poserMeuble(e, { type, point: { x: maison.x + x, y: maison.y + y }, angle: 0 }); if (r.ok && r.etat.meubles.at(-1).maisonId) [e, fait] = [r.etat, true]; } }
  e = S.activerMobilier(F.batiTout(sim(e, { pieces: 260 }))).etat;
  const matin = (x) => x.horloge.heure > 11 && x.horloge.heure < 13;
  // Une famille n'a plus de pain, ni de pièces.
  let faim = sim(e, { familles: { ...e.simulation.familles, familles: D.familles(e).map((f) => (f.id === l[0].id ? { ...f, bourse: 5, compte: { ...f.compte, grenier: 30, repere: 30, cote: 0 } } : f)) } });
  faim = D.jusqua(faim, (x) => !!x.simulation.familles.village.emprunt && matin(x), 24 * 6);
  // La même dette, six jours avant de rendre, et la bourse presque vide.
  const gage = S.lirePrets(e).gages.find((g) => g.genre === 'meuble');
  const du = S.emprunter(e, 'banquier', 100, [gage.cle]);
  if (!du.ok) throw new Error(du.raison);
  const bientot = sim(D.jusqua(sim(du.etat, { prets: { ...du.etat.simulation.prets, liste: du.etat.simulation.prets.liste.map((p) => ({ ...p, maj: 0, fin: du.etat.simulation.pas + 7 * 1440 })) } }), (x) => matin(x) && S.lirePrets(x).prets[0].jours <= 6, 24 * 4), { pieces: 60 });
  // Un ouvrier de deux ans.
  let f = V.auDebutDe(V.unVillage(1), 'ordinaire');
  f = sim(f, { familles: { ...f.simulation.familles, prochaine: Number.MAX_SAFE_INTEGER } });
  for (let j = 0; j < 42; j++) f = S.avancer(f, 24);
  f = F.donner(F.engager(V.auRang(f, 3, 12), 'potier', { x: d.o.x + 10, y: d.o.y + 8 }), 'pain', 200, { x: d.o.x + 11, y: d.o.y + 9 });
  f = sim(f, { personnes: f.simulation.personnes.map((p) => (p.contrat ? { ...p, contrat: { ...p.contrat, depuis: f.simulation.pas - 97 * 1440 } } : p)) });
  f = D.jusqua(f, (x) => D.familles(x).some((y) => y.fondateur) && matin(x), 24 * 40);
  // Un canal, et rien autour : le moulin se tourne tout seul.
  const { sauvagesPres } = await v.ssrLoadModule('/src/modele/monde.ts');
  const at = { x: d.o.x + 14, y: d.o.y + 36 };
  let g = d.e;
  const arbres = sauvagesPres(g, { x0: at.x - 16, y0: at.y - 16, x1: at.x + 16, y1: at.y + 16 }).map((x) => ({ id: x.id }));
  g = V.auRang(sim({ ...g, carte: { ...g.carte, sauvages: [...g.carte.sauvages, ...arbres] }, exterieurs: g.exterieurs.filter((x) => Math.hypot(x.x - at.x, x.y - at.y) > 16) }, { terrassement: { canaux: Array.from({ length: 24 }, (_, i) => ({ x: Math.floor(at.x) + (i % 2), y: Math.floor(at.y) - 6 + Math.floor(i / 2), depuis: 0 })), fosses: [], remblais: [], portees: [] } }), 3, 14);
  await v.close();
  return (dettes = { faim: texte(faim), bientot: texte(bientot), fonder: texte(f), moulin: texte(g), at, gage: gage.cle, affames: l[0].id });
}
/** Emprunter, mettre en garantie, rendre ; prêter à une famille ; l'ouvrier qui fonde une famille ; la roue du moulin. */
async function prets(vue) {
  const d = await preparerPrets();
  let o = await paysNeuf(vue, 'prets', undefined, d.faim);
  let { page, t, lire, photo } = o;
  const sim = () => lire(() => window.jeu.session.partie.etat.simulation);
  const carte = async () => (await page.locator('.carte-famille').innerText()).replace(/\s+/g, ' ');
  const royaume = async () => (await page.locator('.royaume').innerText()).replace(/\s+/g, ' ');
  const cle = async (c) => { const q = `.royaume [data-cle="${c}"]`; await page.waitForSelector(q, { timeout: 15000 }); await lire((x) => document.querySelector(x).scrollIntoView({ block: 'center' }), q); await o.attendre(250); await taper(o, q); await o.attendre(500); };
  const pause = () => lire(() => window.jeu.session.partie.reglerVitesse(0));
  const lesPrets = async () => { await t.bouton('Royaume', '.outils'); await versPage(o, 'Argent', 'Prêts'); await o.attendre(500); };
  const droit = async (quoi) => verifier(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.royaume .ligne-r')].every((x) => x.scrollWidth <= x.clientWidth + 1)), `${quoi} : rien ne dépasse de l’écran`);
  await pause();
  await lire((id) => window.jeu.session.familles.ouvrir(id), d.affames);
  await page.waitForSelector('.carte-famille:visible', { timeout: 8000 });
  await o.attendre(900);
  verifier(/Ils veulent \d+ pièces Ils n’ont presque plus rien Refuser Prêter/.test(await carte()), `la famille demande un prêt (${await carte()})`);
  await photo('ils-demandent-un-pret');
  const avant = (await sim()).pieces;
  const { emprunt } = (await sim()).familles.village;
  await taper(o, '.carte-famille [data-cle="emprunt/oui"]');
  await o.attendre(700);
  verifier((await sim()).pieces === avant - emprunt.somme && /\d+ Dette/.test(await carte()), `tu leur as prêté (${await carte()})`);
  await photo('ils-te-doivent');
  await fermerCarte(o);
  await lesPrets();
  verifier(/Emprunter/.test(await royaume()) && /Te doivent encore/.test(await royaume()), `la page Prêts (${(await royaume()).slice(0, 500)})`);
  await droit('la page Prêts');
  await photo('la-page');
  await cle('preteur/banquier');
  await cle(`gage/${d.gage}`);
  verifier(/Tu rendras 110 pièces Dans un an/.test(await royaume()) && /d’abord les pièces de ta bourse \(pas le coffre\), puis ta garantie : [^.]+\. Il peut aussi prendre des marchandises\./.test(await royaume()), `la somme, l’intérêt, la garantie, et ce qu’il prendrait de plus, dits avant d’emprunter (${(await royaume()).slice(0, 900)})`);
  await droit('un nouveau prêt');
  await photo('nouveau-pret');
  const p0 = (await sim()).pieces;
  await cle('pret/emprunter');
  verifier((await sim()).pieces === p0 + 100 && (await sim()).prets.liste.length === 1 && /Ta dette/.test(await royaume()), `le banquier prête tout de suite (${(await royaume()).slice(0, 400)})`);
  await photo('emprunte');
  await taper(o, '.royaume .retour');
  await o.recharger();
  verifier((await sim()).prets?.liste.length === 1, 'la dette revient après rechargement');
  await o.contexte.close();
  // Six jours avant.
  o = await paysNeuf(vue, 'prets-bientot', undefined, d.bientot);
  ({ page, t, lire, photo } = o);
  await pause();
  await lesPrets();
  verifier(/60 \/ 1\d\d/.test(await royaume()) && /12 jours de plus/.test(await royaume()), `il manque des pièces (${(await royaume()).slice(0, 500)})`);
  await droit('la dette');
  await photo('il-te-manque');
  const id = (await sim()).prets.liste[0].id;
  await cle(`delai/${id}`);
  verifier((await sim()).prets.liste[0].delais === 1, 'douze jours de plus');
  await cle(`rendre/${id}`);
  verifier((await sim()).pieces === 0 && (await sim()).prets.liste.length === 1, 'une partie est rendue');
  await photo('une-partie-rendue');
  await o.contexte.close();
  // Un ouvrier voudrait fonder une famille.
  o = await paysNeuf(vue, 'prets-fonder', undefined, d.fonder);
  ({ page, t, lire, photo } = o);
  await pause();
  await lire(() => { const f = window.jeu.session.partie.etat.simulation.familles.familles.find((x) => x.fondateur); window.jeu.session.familles.ouvrir(f.id); });
  await page.waitForSelector('.carte-famille:visible', { timeout: 8000 });
  await o.attendre(1500);
  verifier(/(Il|Elle) partira de chez toi/.test(await carte()) && /Peindre/.test(await carte()) && /travaille pour toi depuis deux ans/.test(await page.locator('.carte-famille').getAttribute('aria-label')), `l’ouvrier demande une terre (${await carte()})`);
  await photo('fonder-une-famille');
  await o.contexte.close();
  // La roue du moulin.
  o = await paysNeuf(vue, 'prets-moulin', undefined, d.moulin);
  ({ page, t, lire, photo } = o);
  await pause();
  await o.autour(d.at, 9);
  await o.attendre(1500);
  await lire(() => { const { session: s } = window.jeu; s.changerOnglet('jardin'); s.ouvrir(null); s.placer({ genre: 'exterieur', type: 'moulin_eau', modele: 0 }); });
  await o.attendre(600);
  await t.toucher(await o.m(d.at.x - 4, d.at.y - 3));
  await o.attendre(2500);
  const roue = await lire(() => { const e = window.jeu.session.partie.etat.exterieurs.find((x) => x.type === 'moulin_eau'); return e && { x: e.x + 2.6 * Math.cos(e.angle), y: e.y + 2.6 * Math.sin(e.angle) }; });
  verifier(!!roue && Math.floor(roue.x) >= Math.floor(d.at.x) && Math.floor(roue.x) <= Math.floor(d.at.x) + 1, `la roue est dans l’eau (${JSON.stringify(roue)})`);
  await photo('la-roue-dans-l-eau');
  await o.contexte.close();
  console.log(`Emprunter, rendre, prêter, fonder une famille, la roue du moulin (${vue}).`);
}
/** Le loyer porté chez soi, la page des impôts, l'aide à une famille, son départ, la maison rachetée, la zone commune. */
async function impots(vue) {
  const d = await preparerVillage();
  const o = await paysNeuf(vue, 'impots', undefined, d.texte);
  const { page, t, lire, photo } = o;
  const f = () => lire(() => window.jeu.session.partie.etat.simulation.familles.familles[0]);
  const village = () => lire(() => window.jeu.session.partie.etat.simulation.familles.village);
  const carte = async () => (await page.locator('.carte-famille').innerText()).replace(/\s+/g, ' ');
  const vitesse = (v) => lire((x) => window.jeu.session.partie.reglerVitesse(x), v);
  const royaume = async () => (await page.locator('.royaume').innerText()).replace(/\s+/g, ' ');
  /** Change le compte de la famille, sans attendre une année : l'essai porte sur l'écran. */
  const regler = (compte) => lire((c) => { const { partie } = window.jeu.session; const e = partie.etat; const s = e.simulation.familles; partie.vivre({ ...e, simulation: { ...e.simulation, familles: { ...s, familles: s.familles.map((x) => (x.compte ? { ...x, compte: { ...x.compte, ...(typeof c === 'string' ? new Function('x', 'pas', `return ${c}`)(x, e.simulation.pas) : c) } } : x)) } } }); }, compte);
  const ouvrirRoyaume = async (onglet, ecran) => {
    await t.bouton('Royaume', '.outils');
    await versPage(o, onglet, ecran);
    await o.attendre(600);
  };
  await vitesse(0);
  // L'estime du village : une barre jaune de plus, tout à gauche, et la même dans la fiche « Toi ».
  await page.waitForSelector('.barres-vie > .or', { timeout: 20000 });
  verifier(await lire(() => { const l = [...document.querySelectorAll('.barres-vie > span')]; return l.length === 7 && l[0].classList.contains('or') && /^Toi : estime \d+ sur 100, humeur/.test(document.querySelector('.vie').getAttribute('aria-label')); }), 'l’estime est la première des sept barres, en jaune');
  if (vue === 'portrait') await page.setViewportSize({ width: 360, height: 740 });
  await o.attendre(600);
  verifier(await lire(() => { const [a, b] = ['.vie', '.pastille-debuts'].map((x) => document.querySelector(x)); const r = b && !b.hidden && b.offsetParent ? b.getBoundingClientRect() : null; const v = a.getBoundingClientRect(); return v.right <= innerWidth && (!r || (r.left >= v.right - 1 && r.right <= innerWidth)); }), 'et rien ne se chevauche');
  await photo('estime');
  await lire(() => { const { session: s } = window.jeu; s.changerOutil('agir'); s.recolte.ouvrir({ personneId: 'joueur' }); });
  await o.attendre(700);
  verifier(/Estime/.test(await page.locator('.jauges-fiche').first().innerText()), 'la même jauge dans la fiche « Toi »');
  await photo('estime-fiche');
  await lire(() => window.jeu.session.ouvrir(null));
  if (vue === 'portrait') await page.setViewportSize(VUES.portrait);
  await o.attendre(400);
  const p0 = (await f()).terre.parcelle;
  const chez = { x: p0.x + p0.l / 2, y: p0.y + p0.h / 2 };

  // Le loyer : on le voit venir, puis il est là.
  verifier((await lire(() => window.jeu.session.familles.lire(window.jeu.session.partie.etat.simulation.familles.familles[0].id).membres[0].fait)) === 'Apporte son loyer', 'le père est en route avec son loyer');
  await o.autour(await lire(() => window.jeu.session.familles.lire(window.jeu.session.partie.etat.simulation.familles.familles[0].id).ou), 4);
  await o.attendre(2500);
  await photo('le-loyer-en-chemin');
  await vitesse(1);
  verifier(await o.passer(8, () => !!window.jeu.session.partie.etat.simulation.familles.familles[0].compte.dernier && window.jeu.session.partie.etat.horloge.heure > 12), 'le loyer est chez toi');
  await vitesse(0);
  await o.autour(chez, 9);
  await o.attendre(2500);
  await t.toucher(await o.m(p0.x + 0.6, p0.y + p0.h - 0.6));
  await page.waitForSelector('.carte-famille:visible', { timeout: 8000 });
  verifier(/Contents|Ça va|Malheureux/.test(await carte()) && /Dernier loyer/.test(await page.locator('.carte-famille').getAttribute('aria-label')) && /\d+ Loyer\/an/.test(await carte()) && / Vivres/.test(await carte()), `la fiche dit le bonheur, les vivres et le loyer (${await carte()})`);
  await photo('leur-fiche');
  await taper(o, '.carte-famille .infos-gens');
  await o.attendre(600);
  await taper(o, '.carte-famille [data-cle="pli/argent"]');
  await o.attendre(500);
  verifier(/Gagné en un an [\d ]+ Dépensé en un an [\d ]+ Dernier loyer \d+/.test(await carte()), `le « i » montre leur année et leur dernier loyer (${await carte()})`);
  await page.locator('.carte-famille .corps-gens').evaluate((x) => { x.scrollTop = 9999; });
  await photo('leur-annee');
  await fermerCarte(o);

  // Les impôts : on glisse, la page prévient, rien ne change ; puis on applique, puis on fait grâce.
  await ouvrirRoyaume('Argent', 'Impôts');
  verifier(/Loyer et cens/.test(await royaume()) && /10 %/.test(await royaume()), 'la page Impôts');
  await photo('impots');
  const curseur = async () => page.locator('.curseur-r').first().boundingBox();
  const glisser = async (de, a) => {
    const b = await curseur();
    const x = (q) => b.x + 13 + ((b.width - 26) * q) / 100;
    if (o.ordi) { await page.mouse.move(x(de), b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(x(a), b.y + b.height / 2, { steps: 10 }); await page.mouse.up(); await o.attendre(300); } else { await t.glisser([{ x: x(de), y: b.y + b.height / 2 }, { x: x(a), y: b.y + b.height / 2 }]); await o.attendre(300); }
  };
  await glisser(10, 60);
  const montre = Number(await page.locator('.curseur-r').first().inputValue());
  verifier(montre > 52 && montre < 68, `le doigt glisse le curseur (${montre} %)`);
  verifier(/ruine tes gens/.test(await royaume()) && /partirait dans/.test(await royaume()), `elle prévient avant de valider (${(await royaume()).slice(0, 500)})`);
  await photo('impots-trop-lourds');
  verifier(!(await village()).taux, 'rien n’est encore appliqué');
  await glisser(montre, 20);
  await taper(o, '.royaume .actions-r .principal');
  await o.attendre(500);
  const { taux } = await village();
  verifier(taux.loyer > 12 && taux.loyer < 28, `c’est appliqué (${JSON.stringify(taux)})`);
  await photo('impots-appliques');
  await taper(o, '.royaume .actions-r .plat-r');
  await o.attendre(400);
  verifier(!(await village()).grace && /Faire grâce \?/.test(await royaume()), 'faire grâce est sans retour : on demande d’abord');
  await photo('grace-question');
  await taper(o, '[data-cle="oui/impots/grace"]');
  await o.attendre(600);
  verifier((await village()).grace > 0 && /encore 12 jours/.test(await royaume()), 'la grâce est faite');
  await photo('grace');
  await versPage(o, 'Mon rang', 'Rang');
  await o.attendre(300);
  await versPage(o, 'Mon rang', 'Réputation');
  await o.attendre(600);
  verifier(/Tu as fait grâce/.test(await royaume()) && /Réputation/.test(await royaume()), 'la page de l’estime');
  await photo('estime');
  await taper(o, '.royaume .retour');

  // Une mauvaise passe : ils demandent huit jours de pain, on les leur donne ; puis leur toit.
  await regler('{ grenier: 20, cote: 0, repere: 20, faim: 2, bonheur: 38, toit: 13, demande: { pas, ouverte: true } }');
  await page.waitForFunction(() => { const b = document.querySelector('.annonce-visiteur'); return b && !b.hidden && /demandent de l’aide/.test(b.textContent); }, null, { timeout: 15000 });
  await photo('ils-demandent');
  await taper(o, '.annonce-visiteur');
  await page.waitForSelector('.carte-famille:visible', { timeout: 8000 });
  await o.attendre(2500);
  verifier(/Il leur manque 8 jours de pain Tu .* Refuser Donner .*Leur toit fuit Aider/.test(await carte()), `ils sont mal en point (${await carte()})`);
  await photo('mal-en-point');
  const pain = await lire(() => window.jeu.session.partie.etat.simulation.stocks.reduce((s, x) => s + (x.contenu.legumes ?? 0), 0));
  await taper(o, '.carte-famille [data-cle="aide/oui"]');
  await o.attendre(700);
  verifier((await f()).compte.faim === 0 && (await lire(() => window.jeu.session.partie.etat.simulation.stocks.reduce((s, x) => s + (x.contenu.legumes ?? 0), 0))) < pain, 'les vivres sont donnés');
  await taper(o, '.carte-famille [data-cle="aider"]');
  await o.attendre(700);
  verifier((await f()).compte.toit === 0, 'leur toit est refait');
  await photo('sauves');
  await fermerCarte(o);

  // Ils s'en vont : annoncé, puis la charrette ; leur maison se rachète.
  await regler("{ part: { pas: pas + 200, cause: 'malheur' }, bonheur: 12, triste: 20 }");
  await o.attendre(1500);
  await photo('depart-annonce');
  const nom = (await f()).nom;
  await vitesse(5);
  verifier(await o.passer(48, () => window.jeu.session.partie.etat.simulation.familles.familles[0]?.etape === 'repart'), 'ils reprennent la route');
  await vitesse(0);
  await o.autour(await lire(() => window.jeu.session.familles.lire(window.jeu.session.partie.etat.simulation.familles.familles[0].id).ou), 7);
  await o.attendre(2500);
  await photo('ils-partent');
  await vitesse(5);
  verifier(await o.passer(48, () => !window.jeu.session.partie.etat.simulation.familles.familles.some((x) => x.id === 'famille-1')), 'ils sont partis');
  await vitesse(0);
  // Trente-huit jours plus tard, personne ne l'a entretenue.
  await lire(() => { const { partie } = window.jeu.session; const e = partie.etat; const s = e.simulation.familles; partie.vivre({ ...e, simulation: { ...e.simulation, familles: { ...s, laissees: s.laissees.map((l) => ({ ...l, depuis: l.depuis - 44 * 1440 })) } } }); });
  await o.autour(chez, 8);
  await o.attendre(4500);
  await photo('a-l-abandon');
  await t.toucher(await o.m(p0.x + 0.6, p0.y + p0.h - 0.6));
  await page.waitForSelector('.carte-famille:visible', { timeout: 8000 });
  verifier(new RegExp(`Maison des ${nom}`).test(await carte()) && /Racheter/.test(await carte()), `la maison laissée se rachète (${await carte()})`);
  await photo('racheter');
  const avant = await lire(() => [window.jeu.session.partie.etat.maisons.length, window.jeu.session.partie.etat.simulation.pieces]);
  await taper(o, '.carte-famille [data-cle="racheter"]');
  await page.waitForSelector('.carte-famille [data-cle="question/oui"]', { timeout: 8000 });
  await o.attendre(500);
  const prix = Number(/Pour ([\d\s]+)\spièces/.exec(await page.locator('.carte-famille .encadre-gens').innerText())?.[1].replace(/\s/g, ''));
  verifier(prix >= 100 && (await lire(() => window.jeu.session.partie.etat.simulation.pieces)) === avant[1], `une question d’abord, avec le prix (${prix})`);
  await photo('racheter-question');
  await taper(o, '.carte-famille [data-cle="question/oui"]');
  await o.attendre(3000);
  const apres = await lire(() => [window.jeu.session.partie.etat.maisons.length, window.jeu.session.partie.etat.simulation.pieces]);
  verifier(apres[0] === avant[0] + 1 && apres[1] < avant[1], `elle est à toi (${avant} puis ${apres})`);
  await photo('rachetee');

  // La zone commune, au doigt, puis sa place dans la page Maisons.
  await t.main.laCase('zones', 'Zone commune');
  await photo('zone-commune-liste');
  await t.main.clic('.fort-k');
  await o.attendre(400);
  // Tout le terrain est commun au départ : on en efface un coin, et l'on garde le reste.
  const commune = () => lire(() => window.jeu.session.partie.etat.simulation.terres.liste.filter((z) => z.sorte === 'commune').reduce((n, z) => n + z.cases.reduce((k, [, ...r]) => k + r.reduce((q, v, i) => q + (i % 2 ? v : -v), 0), 0), 0));
  const tout = await commune();
  // Le petit panneau est en bas de l'écran : on efface au milieu.
  await o.autour({ x: d.puits.x + 8, y: d.puits.y + 4 }, 13);
  await taper(o, '.dictee button:text-is("Effacer")');
  await o.peindre({ x: d.puits.x + 3, y: d.puits.y + 2 }, { x: d.puits.x + 12, y: d.puits.y + 3 });
  verifier(/Zone commune, \d+/.test((await page.locator('.dictee').innerText()).replace(/\s+/g, ' ')), 'la zone dit sa surface');
  await photo('zone-peinte');
  await taper(o, '.dictee button:text-is("Garder")');
  await o.attendre(1500);
  const garde = await commune();
  verifier(garde > 0 && garde < tout, `la zone est là, moins ce qu’on a effacé (${tout} puis ${garde})`);
  await photo('zone-commune');
  await ouvrirRoyaume('Domaine', 'Maisons');
  // D'un seul coup : la page se redessine chaque seconde, et un titre gardé en main peut être remplacé entre-temps.
  await page.waitForFunction(() => { const h = [...document.querySelectorAll('.royaume h2')].find((x) => x.textContent.includes('Zone commune')); h?.scrollIntoView({ block: 'nearest' }); return !!h; }, null, { timeout: 10000 });
  verifier(/Le puits/.test(await royaume()) && /Le four/.test(await royaume()), 'les lieux communs, dans Maisons');
  await photo('lieux-communs');
  await o.recharger();
  verifier((await commune()) === garde && (await village()).taux.loyer === taux.loyer, 'tout est là après un rechargement');
  await o.contexte.close();
  console.log(`Le loyer, les impôts, l’aide, le départ, le rachat et la zone commune (${vue}).`);
}

let foyers = null;
/** Deux parties toutes prêtes (`src/jeu/banc/domaine.ts`) : un foyer où Alix travaille et te plaît déjà ; une famille de six. */
async function preparerFoyers() {
  if (foyers) return foyers;
  const v = await createServer({ logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
  const [M, c, D] = await Promise.all(['/src/modele/index.ts', '/src/carte/index.ts', '/src/jeu/banc/domaine.ts'].map((x) => v.ssrLoadModule(x)));
  M.brancherCarte(c.generateur, c.climatPour);
  const texte = (nom, e) => JSON.stringify({ nom, partie: M.serialiser(e) });
  const { o } = D.domaine();
  const r = { o, seul: texte('Le foyer', D.plait(D.unFoyer(), 62)), six: texte('La maisonnée', D.uneFamille()), lettre: texte('La lettre', D.uneLettre()), adopter: texte('Adopter', D.deQuoiAdopter()), vieille: texte('La vieille maison', D.uneVieilleFamille()), veille: texte('La veille', D.laVeille()), libre: texte('Paysan libre', D.familleLibre()) };
  await v.close();
  return (foyers = r);
}
/** Ma famille : la rencontre sur la carte, la promenade, la demande, les noces ; puis une maison de six, les questions, l'arbre, la page de chacun, la chronique. */
async function maFamille(vue) {
  const d = await preparerFoyers();
  const royaume = async (o) => (await o.page.locator('.royaume .contenu').innerText()).replace(/\s+/g, ' ');
  const ecran = async (o, rubrique, nom) => {
    if (!(await o.page.locator('.royaume').isVisible())) await o.t.bouton('Royaume', '.outils');
    await versPage(o, rubrique, nom);
    await o.attendre(400);
  };
  /** Rien ne déborde, et chaque bouton de la page fait au moins 44 px. */
  const tient = async (o, quoi) => {
    const x = await o.lire(() => { const c = document.querySelector('.royaume .contenu'); return { deborde: c.scrollWidth - c.clientWidth, petits: [...c.querySelectorAll('button, input')].filter((b) => { const r = b.getBoundingClientRect(); return r.width && (r.height < 43.5 || r.width < 43.5); }).map((b) => `${b.textContent || b.getAttribute('aria-label')} ${Math.round(b.getBoundingClientRect().width)}×${Math.round(b.getBoundingClientRect().height)}`) }; });
    verifier(x.deborde <= 1 && !x.petits.length, `${quoi} : tient dans l’écran, boutons de 44 px (${JSON.stringify(x)})`);
  };
  /** Ouvre une rangée repliée, si elle est là et fermée. */
  const deplier = async (o, cle) => { const b = o.page.locator(`.royaume [data-cle="rangee/${cle}"][aria-expanded="false"]`); if (await b.count()) { await b.click(); await o.attendre(300); } };
  let o = await paysNeuf(vue, 'mafamille', undefined, d.seul);
  const vitesse = (v) => o.lire((x) => window.jeu.session.partie.reglerVitesse(x), v);
  const lignee = () => o.lire(() => window.jeu.session.partie.etat.simulation.lignee);
  const ou = (id) => o.lire((x) => { const p = window.jeu.session.partie.etat.simulation.personnes.find((q) => q.id === x); return { x: p.x, y: p.y }; }, id);
  const carte = async () => (await o.page.locator('.carte-rencontre').innerText()).replace(/\s+/g, ' ');
  await vitesse(0);
  await ecran(o, 'Gens', 'Ma famille');
  await deplier(o, 'qui-te-plait');
  verifier(/Alix/.test(await royaume(o)) && /Vous vous plaisez/.test(await royaume(o)), `Alix est là (${await royaume(o)})`);
  await tient(o, 'Ma famille, seul');
  await o.photo('qui-te-plait');
  await o.page.locator('.royaume .retour').first().click();
  // Sur la carte : la fiche d'Alix, puis « Faire connaissance ».
  await o.lire(() => { const s = window.jeu.session; s.changerOutil('agir'); s.maFamille.ouvrir('journalier-900'); });
  await o.page.waitForSelector('.carte-rencontre:visible', { timeout: 8000 });
  await o.autour(await ou('journalier-900'), 6);
  await o.attendre(1500);
  verifier(/Vous vous plaisez 62 /.test(await carte()) && /Se promener \+8 Offrir \S.* Demander Pas certain Offrir : \S.*$/.test(await carte()) && /réponse peut être non/.test(await o.page.locator('.carte-rencontre [data-cle="demander"]').getAttribute('aria-label')), `la carte dit tout (${await carte()})`);
  await o.photo('la-rencontre');
  await o.page.locator('.carte-rencontre button').filter({ hasText: 'Se promener' }).click();
  await o.attendre(400);
  verifier(!!(await lignee()).promenade, 'ils partent se promener');
  await vitesse(1);
  await o.page.waitForFunction(() => { const s = window.jeu.session.partie.etat.simulation; return s.lignee.promenade && s.pas > s.lignee.promenade.rejoint + 22; }, null, { timeout: 90000 });
  await vitesse(0);
  await o.autour(await ou('joueur'), 5);
  await o.attendre(1500);
  const [a, b] = [await ou('joueur'), await ou('journalier-900')];
  verifier(Math.hypot(a.x - b.x, a.y - b.y) < 4, `ils marchent ensemble (${Math.hypot(a.x - b.x, a.y - b.y).toFixed(1)} m)`);
  await o.photo('en-promenade');
  await vitesse(5);
  verifier(await o.passer(3, () => !window.jeu.session.partie.etat.simulation.lignee.promenade), 'la promenade est finie');
  await vitesse(0);
  verifier(Object.values((await lignee()).cours)[0].barre === 70, `la barre est montée (${JSON.stringify((await lignee()).cours)})`);
  await ecran(o, 'Gens', 'Ma famille');
  await deplier(o, 'qui-te-plait');
  await o.page.locator('.royaume button').filter({ hasText: /^Demander$/ }).first().click();
  await o.attendre(300);
  verifier(/Demander Alix en mariage \?/.test(await royaume(o)) && !(await lignee()).noces, 'une question d’abord');
  await o.page.locator('[data-cle^="oui/demander/"]').click();
  await o.attendre(500);
  await deplier(o, 'a-faire');
  verifier(/Tes noces avec Alix/.test(await royaume(o)), 'les noces sont prévues');
  await tient(o, 'les noces');
  await o.photo('les-noces-prevues');
  await o.page.locator('.royaume .retour').first().click();
  await vitesse(5);
  verifier(await o.passer(24 * 4, () => !!window.jeu.session.partie.etat.simulation.lignee.conjoint), 'ils sont mariés');
  await vitesse(0);
  await o.autour(await ou('joueur'), 5);
  await o.attendre(2000);
  await o.photo('le-jour-des-noces');
  await ecran(o, 'Gens', 'Ma famille');
  verifier(/Souhaiter un enfant/.test(await royaume(o)), `on peut souhaiter un enfant (${await royaume(o)})`);
  await o.page.locator('.royaume [data-cle="souhaiter"]').click();
  await o.attendre(500);
  verifier(!!(await lignee()).naissance, 'un enfant est souhaité');
  await o.contexte.close();

  // Une maison de six.
  o = await paysNeuf(vue, 'mafamille-six', undefined, d.six);
  await vitesse(0);
  await ecran(o, 'Gens', 'Ma famille');
  await deplier(o, 'a-faire');
  const t = await royaume(o);
  verifier(/Choisis son prénom/.test(t) && /Thomas a 12 ans/.test(t) && /Lise 8 ans/.test(t) && /Jean 4 ans/.test(t), `toute la famille (${t})`);
  await tient(o, 'une maison de six');
  await o.photo('la-famille');
  await o.lire(() => { document.querySelector('.royaume .arbre-std').scrollIntoView({ block: 'start' }); });
  await o.photo('l-arbre');
  await o.lire(() => { document.querySelector('.royaume .contenu').scrollTop = 0; });
  // Le prénom, tapé ; puis le métier de Thomas.
  await o.page.locator('[data-cle^="nom/question/"]').first().fill('Rose');
  await o.page.locator('[data-cle^="garder/question/"]').first().click();
  await o.attendre(500);
  verifier((await lignee()).enfants.some((x) => x.nom === 'Rose' && !x.aNommer), 'le nouveau-né s’appelle Rose');
  await o.page.locator('[data-cle="choisir/enfant-1"]').click();
  await o.attendre(300);
  await tient(o, 'le choix du métier');
  await o.photo('son-metier');
  await o.page.locator('[data-cle="metier/menuisier"]').click();
  await o.attendre(500);
  verifier(/menuisier avec Alix/.test(await royaume(o)), `Thomas apprend avec Alix (${await royaume(o)})`);
  verifier(/enfant de toi et Alix/.test(await royaume(o)), `sa fiche, déjà ouverte (${await royaume(o)})`);
  await tient(o, 'la fiche de Thomas');
  await o.photo('la-fiche-de-thomas');
  await ecran(o, 'Mon rang', 'Chronique');
  verifier(/Tu épouses Alix/.test(await royaume(o)) && /Naissance de Rose/.test(await royaume(o)), `la chronique (${await royaume(o)})`);
  await tient(o, 'la chronique');
  await o.photo('la-chronique');
  if (vue === 'portrait') {
    await o.page.setViewportSize({ width: 360, height: 640 });
    for (const [r, n] of [['Mon rang', 'Chronique'], ['Gens', 'Ma famille']]) { await ecran(o, r, n); await tient(o, `${n} à 360 px`); await o.photo(`petit-${n === 'Chronique' ? 'chronique' : 'famille'}`); }
    await o.page.setViewportSize(VUES.portrait);
  }
  await o.page.locator('.royaume .retour').first().click();
  // Sur la carte : le toit ouvert, le berceau, les petits qui jouent.
  await o.autour({ x: d.o.x + 5, y: d.o.y + 6 }, 6.5);
  await o.lire(() => { const s = window.jeu.session; const id = s.partie.etat.simulation.lignee.maisonId; if (!s.toits.has(id)) s.basculerToitDe(id); });
  await o.attendre(2500);
  await o.photo('la-maisonnee');
  await o.contexte.close();

  // La lettre d'un parti, au doigt : l'annonce, la lettre, inviter ; il ou elle arrive, et l'on touche l'invité.
  const passer5 = async (heures, fini) => { await vitesse(5); const r = await o.passer(heures, fini); await vitesse(0); return r; };
  o = await paysNeuf(vue, 'mafamille-lettre', undefined, d.lettre);
  await vitesse(1);
  await o.page.waitForFunction(() => { const b = document.querySelector('.annonce-visiteur'); return b && !b.hidden && /lettre propose/.test(b.textContent); }, null, { timeout: 40000 });
  await vitesse(0);
  await o.photo('annonce');
  await taper(o, '.annonce-visiteur');
  await o.page.waitForSelector('.royaume:visible', { timeout: 8000 });
  await deplier(o, 'a-faire');
  verifier(/t’écrit/.test(await royaume(o)), `la lettre attend (${await royaume(o)})`);
  const doigt = async (cle) => { await o.attendre(300); await toucherCle(o, cle); await o.attendre(500); };
  await doigt('lire-parti');
  verifier(/passer trois jours chez toi/.test(await royaume(o)) && /pièces/.test(await royaume(o)), 'la lettre se lit');
  await tient(o, 'la lettre');
  await o.photo('la-lettre');
  await doigt('parti/oui');
  verifier((await lignee()).invite?.etape === 'vient', 'l’invité se met en route');
  await o.page.locator('.royaume .retour').first().click();
  verifier(await passer5(24 * 3, () => window.jeu.session.partie.etat.simulation.lignee.invite?.etape === 'la' && window.jeu.session.partie.etat.horloge.heure > 8 && window.jeu.session.partie.etat.horloge.heure < 17), 'l’invité est arrivé');
  const coin = await o.lire(() => window.jeu.session.partie.etat.simulation.lignee.invite.coin[0]);
  await o.autour(coin, 6);
  await o.attendre(1200);
  await o.t.toucher(await o.m(coin.x, coin.y));
  await o.page.waitForSelector('.carte-rencontre:visible', { timeout: 8000 });
  verifier(/par lettre/.test(await carte()), `sa carte s’ouvre (${await carte()})`);
  await o.photo('l-invite');
  await o.contexte.close();

  // Adopter, au doigt : le bouton, le lendemain matin, et son prénom.
  o = await paysNeuf(vue, 'mafamille-adopter', undefined, d.adopter);
  await vitesse(0);
  await ecran(o, 'Gens', 'Ma famille');
  await doigt('adopter');
  verifier((await lignee()).adoption === undefined && /Adopter un enfant \?/.test(await royaume(o)), 'adopter demande « Oui »');
  await doigt('oui/adopter');
  verifier((await lignee()).adoption !== undefined, `un enfant est en route (${await royaume(o)})`);
  await o.page.locator('.royaume .retour').first().click();
  verifier(await passer5(40, () => window.jeu.session.partie.etat.simulation.lignee.nes > 0), 'l’enfant est arrivé');
  await vitesse(1);
  await o.page.waitForFunction(() => { const b = document.querySelector('.annonce-visiteur'); return b && !b.hidden && /arrivée? chez toi/.test(b.textContent); }, null, { timeout: 40000 });
  await vitesse(0);
  await taper(o, '.annonce-visiteur');
  await o.page.waitForSelector('.royaume:visible', { timeout: 8000 });
  await deplier(o, 'a-faire');
  verifier(/arrive chez toi/.test(await royaume(o)), `on lui souhaite la bienvenue (${await royaume(o)})`);
  await tient(o, 'l’enfant adopté');
  await o.photo('adopte');
  await o.page.locator('[data-cle^="garder/question/"]').first().click();
  await o.attendre(500);
  verifier(!(await o.page.locator('[data-cle="rangee/a-faire"]').count()), 'son prénom est gardé');
  await o.contexte.close();

  // Passer la main, au doigt.
  o = await paysNeuf(vue, 'mafamille-suite', undefined, d.vieille);
  await vitesse(0);
  const richesse = () => o.lire(() => { const s = window.jeu.session.partie.etat.simulation; return JSON.stringify([s.pieces, s.richesse.niveau, s.richesse.rang, s.personnes.length, window.jeu.session.partie.etat.maisons.length]); });
  const avant = await richesse();
  await ecran(o, 'Gens', 'Ma famille');
  await doigt('heritier');
  verifier(/Qui te suivra/.test(await royaume(o)) && /Thomas/.test(await royaume(o)) && /neveu/.test(await royaume(o)), `Mon héritier (${await royaume(o)})`);
  await tient(o, 'Mon héritier');
  await o.photo('mon-heritier');
  await doigt('heritier/passer');
  verifier(/On ne revient pas en arrière/.test(await royaume(o)), 'on demande si l’on est sûr');
  await tient(o, 'passer la main');
  await o.photo('es-tu-sur');
  await doigt('heritier/oui');
  await o.page.waitForSelector('.dialogue:visible', { timeout: 8000 });
  verifier(/Te voilà Thomas/.test(await o.page.locator('.dialogue').innerText()), 'on l’explique');
  await o.photo('te-voila-thomas');
  await o.page.locator('.dialogue .principal').click();
  await vitesse(0);
  verifier((await richesse()) === avant, `rien ne s’est perdu (${avant} ; ${await richesse()})`);
  if (!(await o.page.locator('.royaume').isVisible())) await ecran(o, 'Gens', 'Ma famille');
  verifier(/Génération 2 sur 2/.test(await royaume(o)) && /Sous ton toit/.test(await royaume(o)), `l’arbre a deux générations (${await royaume(o)})`);
  await tient(o, 'deux générations');
  await o.photo('deux-generations');
  await doigt('arbre/Génération d’avant');
  verifier(/Génération 1 sur 2/.test(await royaume(o)), 'la flèche remonte');
  await o.page.locator('.royaume .retour').first().click();
  await o.attendre(1200);
  await o.photo('thomas');
  await o.contexte.close();

  // La dernière nuit : le jeu s'arrête, l'explique, et l'on pose une pierre.
  o = await paysNeuf(vue, 'mafamille-pierre', undefined, d.veille);
  // Au plus vite avant, pendant et après : c'est le jeu qui doit s'arrêter. Régler la vitesse après coup pouvait passer derrière lui.
  await vitesse(5);
  verifier(await o.passer(48, () => !!window.jeu.session.partie.etat.simulation.lignee.passage), 'la nuit est passée');
  await o.page.waitForSelector('.dialogue:visible', { timeout: 60000 });
  verifier(/éteint paisiblement/.test(await o.page.locator('.dialogue').innerText()), 'la nuit est racontée');
  verifier(await o.lire(() => window.jeu.session.partie.etat.horloge.vitesse === 0), 'le jeu est en pause');
  await o.photo('la-nuit');
  await o.page.locator('.dialogue .principal').click();
  await vitesse(0);
  await ecran(o, 'Gens', 'Ma famille');
  await deplier(o, 'a-faire');
  verifier(/Poser sa pierre/.test(await royaume(o)), `sa carte (${await royaume(o)})`);
  await o.photo('adieu');
  await doigt('adieu/pierre');
  const la = { x: d.o.x + 14, y: d.o.y + 13 };
  await o.autour(la, 5);
  await o.poser(la);
  const pose = await o.lire(() => window.jeu.session.partie.etat.exterieurs.find((e) => e.type === 'pierre_souvenir'));
  verifier(!!pose, 'la pierre est posée');
  await o.lire((id) => { const { partie } = window.jeu.session; const e = partie.etat; partie.vivre({ ...e, simulation: { ...e.simulation, chantiers: e.simulation.chantiers.filter((c) => c.id !== id), faits: [...e.simulation.faits, { id, genre: 'exterieur', type: 'pierre_souvenir', x: 0, y: 0, qualite: 1 }].map((f) => (f.id === id ? { ...f, x: e.exterieurs.find((x) => x.id === id).x, y: e.exterieurs.find((x) => x.id === id).y } : f)) } }); }, pose.id);
  await o.autour(pose, 3);
  await o.attendre(1500);
  await o.photo('la-pierre');
  await o.contexte.close();

  // Les couleurs, au doigt ; puis on les voit sur le pays.
  o = await paysNeuf(vue, 'mafamille-couleurs', undefined, d.libre);
  await vitesse(0);
  await ecran(o, 'Gens', 'Ma famille');
  await doigt('couleurs');
  await doigt('dessin/croix');
  await doigt('couleur/a/bleu');
  await doigt('couleur/b/or');
  await tient(o, 'Mes couleurs');
  await o.photo('mes-couleurs');
  await doigt('couleurs/oui');
  verifier((await lignee()).couleurs?.dessin === 'croix' && (await lignee()).couleurs.a === 'bleu', 'les couleurs sont prises');
  verifier(/Bleu et jaune d’or/.test(await royaume(o)), `elles se lisent (${await royaume(o)})`);
  await o.page.locator('.royaume .retour').first().click();
  await o.autour({ x: d.o.x + 5, y: d.o.y + 8 }, 7);
  await o.attendre(2500);
  await o.photo('la-maison-en-couleurs');
  await o.contexte.close();
  console.log(`Se plaire, se promener, se marier ; une famille de six ; une lettre, une adoption, passer la main, une pierre, des couleurs (${vue}).`);
}

/** La ferme des lieux (`src/jeu/banc/lieux.ts`), et une famille logée chez le joueur, sans pancarte. */
let fermeDesLieux = null;
async function preparerLieux() {
  if (fermeDesLieux) return fermeDesLieux;
  const v = await createServer({ logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
  const [M, c, S, L, D] = await Promise.all(['/src/modele/index.ts', '/src/carte/index.ts', '/src/simulation/index.ts', '/src/jeu/banc/lieux.ts', '/src/jeu/banc/domaine.ts'].map((x) => v.ssrLoadModule(x)));
  M.brancherCarte(c.generateur, c.climatPour);
  const texte = (e, heure) => JSON.stringify({ nom: 'Clairval', partie: M.serialiser({ ...e, horloge: { ...e.horloge, heure, vitesse: 0 } }) });
  const d = L.lieux();
  const dom = D.domaine();
  const attend = D.quandIlsAttendent(dom.e);
  const { id } = D.familles(attend).find((f) => f.etape === 'attend');
  const r = S.logerFamille(attend, id, dom.vide);
  if (!r.ok) throw new Error(r.raison);
  const loge = D.jusqua(r.etat, (e) => D.familles(e).some((f) => f.id === id && f.etape === 'installee'));
  fermeDesLieux = { d, jour: texte(d.e, 11), nuit: texte(d.e, 23), loge: texte(loge, 11), famille: id, vide: dom.vide };
  await v.close();
  return fermeDesLieux;
}
/** « Pas de pancarte, pas de nom » (chapitre 6) : poser, nommer, renommer, enlever ; la zone commune, la page Lieux, la carte en Regarder, une famille logée. */
async function lieux(vue) {
  const { d, jour, nuit, loge, famille, vide } = await preparerLieux();
  const p = (x, y) => ({ x: d.o.x + x, y: d.o.y + y });
  let o = await paysNeuf(vue, 'lieux', undefined, vue === 'paysage' ? nuit : jour);
  let { page, t, lire, photo } = o;
  const nom = (c) => lire((x) => { const { exterieurs, simulation } = window.jeu.session.partie.etat; const l = Object.entries(simulation.lieux?.pancartes ?? {}).find(([id, y]) => y.lieu === x && exterieurs.some((q) => q.id === id)); return l?.[1].nom ?? null; }, c);
  const combien = () => lire(() => window.jeu.session.partie.etat.exterieurs.length);
  const menu = () => lire(() => { const r = document.querySelector('.roulette'); return r.hidden ? '' : `${r.getAttribute('aria-label')} : ${r.innerText.replace(/\s+/g, ' ')}`; });
  const milieu = async (sel) => { const b = await page.locator(sel).first().boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  /** Rien n'est coupé, et chaque bouton du menu fait 36 points au moins. */
  const enEntier = async (sel, quoi) => {
    const r = await lire((x) => { const e = document.querySelector(x); const b = e.getBoundingClientRect(); return { dehors: b.left < 0 || b.right > innerWidth + 0.5 || (!e.closest('.contenu') && (b.top < 0 || b.bottom > innerHeight + 0.5)), coupes: [...e.querySelectorAll('button, input, b, span, p')].filter((q) => q.offsetParent && (q.getBoundingClientRect().right > b.right + 0.5 || q.getBoundingClientRect().bottom > b.bottom + 0.5)).map((q) => (q.textContent || q.tagName).slice(0, 30)) }; }, sel);
    verifier(!r.dehors && !r.coupes.length, `${quoi} se lit en entier (${JSON.stringify(r)})`);
  };
  // À 320 points, « Aujourd’hui », en bas de Royaume, touche déjà son bord sur toutes les pages : ici, on ne regarde que la page.
  const photoPage = async (quoi) => {
    if (vue !== 'petit') return photo(quoi);
    await enEntier('.royaume .lieux-r', 'la page Lieux');
    await page.screenshot({ path: join(sortie, `lieux-petit-${quoi}.png`) });
  };
  const poserIci = async (q) => { await o.autour(q, 5); await t.toucher(await o.m(q.x, q.y)); await o.attendre(300); };

  // Sans pancarte : pas d'en-tête, « Poser une pancarte » en premier.
  await t.bouton('Agir', '.outils');
  await o.autour(p(9, 8), 7);
  await t.derouler(await o.m(p(9, 5).x, p(9, 5).y));
  verifier(/^Halle, petit menu : Poser une pancarte Pour nommer cette halle/.test(await menu()) && !(await page.locator('.tete-roulette').isVisible()), `aucun en-tête (${await menu()})`);
  await enEntier('.roulette', 'le menu sans pancarte');
  await lire(() => document.querySelector('.roulette .fermer-voix').click());
  await o.attendre(300);
  verifier(!(await page.locator('.roulette').isVisible()), 'la voix a un bouton Fermer');
  await t.derouler(await o.m(p(9, 5).x, p(9, 5).y));
  await photo('sans-pancarte');
  await t.cran('Poser une pancarte');
  verifier(/Pancarte en main : (touche|clique sur) le sol près de la halle\./.test(await o.bandeau()), `la consigne (${await o.bandeau()})`);
  await photo('en-main');
  const avant = await combien();
  await poserIci(p(9, 14.4));
  verifier((await combien()) === avant && /Trop loin/.test(await page.locator('#jeu').innerText()), 'trop loin : rien n’est posé, et le jeu le dit');
  await poserIci(p(9, 11.3));
  verifier((await combien()) === avant + 1 && /Sa pancarte est posée : moins d’un jour/.test((await menu()).replace(/\u00a0/g, ' ')), `le champ s’ouvre (${await menu()})`);
  await page.locator('.roulette .nom-lieu').fill('La Grande Halle');
  await enEntier('.roulette', 'le champ');
  await photo('son-nom');
  await t.toucher(await milieu('.roulette .garder-nom'));
  verifier((await nom(d.halle1)) === 'La Grande Halle' && /^La Grande Halle : La Grande Halle Halle/.test(await menu()), `nommée (${await menu()})`);
  await photo('nommee');
  await page.keyboard.press('Escape');
  await o.attendre(300);
  verifier(!(await page.locator('.roulette').isVisible()), 'Échap ferme le menu');

  // La page Lieux : Poser pour l'autre halle ; le même nom, avec « 2 » ; Voir, en Regarder.
  const versLieux = async () => { await versPage(o, 'Domaine', 'Lieux'); await o.attendre(500); };
  await t.bouton('Royaume', '.outils');
  await versLieux();
  verifier(/Maisons[\s\S]*Zones communes[\s\S]*Travail[\s\S]*La Grande Halle\s+Halle 1, /.test(await page.locator('.royaume .contenu').innerText()), 'trois sections, et « Halle 1 » sous le nom');
  await photoPage('page-lieux');
  await toucherCle(o, `lieu/${d.halle2}`);
  await photoPage('page-sans-pancarte');
  await toucherCle(o, `planter/${d.halle2}`);
  verifier(!(await page.locator('.royaume').isVisible()) && /près de la halle/.test(await o.bandeau()), 'Royaume se ferme, la pancarte est en main');
  await poserIci(p(34, 10.3));
  await page.locator('.roulette .nom-lieu').fill('La Grande Halle');
  await o.attendre(200);
  verifier(/Halle 1 s’appelle déjà ainsi\. Ici, on lira « La Grande Halle 2 »\./.test((await menu()).replace(/\u00a0/g, ' ')), `le même nom se dit avant (${await menu()})`);
  await enEntier('.roulette', 'l’avis');
  await photo('meme-nom');
  // Entrée garde.
  await page.locator('.roulette .nom-lieu').press('Enter');
  await o.attendre(300);
  verifier((await nom(d.halle2)) === 'La Grande Halle 2', 'Entrée garde le nom');
  await page.keyboard.press('Escape');

  // L'herbe de la zone commune répond en son nom.
  await o.autour(p(21, 27), 7);
  await t.derouler(await o.m(p(18, 26).x, p(18, 26).y));
  verifier(/^Zone commune, petit menu : Poser une pancarte Pour nommer cette zone/.test(await menu()), `la zone (${await menu()})`);
  await photo('zone-commune');
  await page.keyboard.press('Escape');

  // La carte : les noms en Regarder seulement.
  await t.bouton('Regarder', '.outils');
  await o.autour(p(21, 9), 16);
  const noms = () => lire(() => window.jeu.session.affichage().noms?.map((x) => x.texte) ?? null);
  verifier(JSON.stringify(await noms()) === '["La Grande Halle","La Grande Halle 2"]', `les noms en Regarder (${JSON.stringify(await noms())})`);
  await o.attendre(600);
  await photo('regarder');
  await t.bouton('Agir', '.outils');
  verifier((await noms()) === null, 'aucun nom en Agir');

  // La pancarte elle-même, puis l'enlever : la question, à côté on y renonce, « Oui » efface.
  await o.autour(p(9, 11), 6);
  await t.derouler(await o.m(p(9, 11.2).x, p(9, 11.2).y));
  verifier(/^Pancarte : Pancarte La Grande Halle/.test(await menu()), `la pancarte (${await menu()})`);
  await t.cran('Modifier');
  // La question est dans le petit menu de la pancarte, comme « Démolir cette maison ? ».
  const enlever = async () => { await o.attendre(500); await t.main.agir('Enlever'); await o.attendre(300); };
  await enlever();
  const question = page.locator('.modif-k .question-cran');
  verifier(/Enlever la pancarte \?\s+Le nom « La Grande Halle » sera effacé\s+Oui/.test((await question.innerText()).replace(/\u00a0/g, ' ')), `la question (${await question.innerText()})`);
  await enEntier('.modif-k', 'la question');
  await photo('enlever');
  await enlever();
  verifier(!(await question.isVisible()) && (await nom(d.halle1)) === 'La Grande Halle', 'retoucher Supprimer y renonce');
  await enlever();
  await o.attendre(300);
  await taper(o, '.modif-k .oui-cran');
  verifier((await nom(d.halle1)) === null && /Pancarte enlevée\. On lit « Halle »\./.test((await page.locator('#jeu').innerText()).replace(/\u00a0/g, ' ')), 'effacé, et dit');
  await photo('enlevee');

  // Une halle tracée sur un atelier nommé : rien pendant le tracé ; la question à « Bâtir », le tracé attend ; « Oui » bâtit.
  await lire((c) => { const { session: s } = window.jeu; const { o: q, four } = c; s.changerOutil('agir'); s.nommer.planter(four); void q; }, { o: d.o, four: d.four });
  await poserIci(p(47.8, 7.6));
  // Un atelier n'a pas de petit menu : le champ est dans sa fenêtre.
  await o.attendre(500);
  await page.locator('.atelier .nom-lieu').fill('Le Four Banal');
  await enEntier('.atelier .champ-nom', 'le champ d’un atelier');
  await photo('atelier-champ');
  // Sur un petit téléphone, clavier ouvert puis refermé : le champ et « Garder » restent entiers, et « Garder » garde.
  if (vue === 'petit') {
    const clavier = (h) => lire((q) => {
      const v = window.visualViewport;
      delete v.height;
      document.querySelector('.faux-clavier')?.remove();
      if (q) {
        Object.defineProperty(v, 'height', { configurable: true, value: innerHeight - q });
        const k = document.createElement('div');
        k.className = 'faux-clavier';
        // Pas tout à fait opaque : la photo du navigateur perdrait la carte derrière lui.
        k.style.cssText = `position:fixed;left:0;right:0;bottom:0;height:${q}px;background:#c9cdd4;z-index:99;opacity:.98`;
        document.body.append(k);
      }
      v.dispatchEvent(new Event('resize'));
    }, h);
    const voir = async (ou) => {
      const r = await lire(() => {
        const [champ, garde] = ['.atelier .nom-lieu', '.atelier .garder-nom'].map((x) => document.querySelector(x));
        const [haut, bas] = [document.querySelector('.haut > *').getBoundingClientRect().bottom, window.visualViewport.height];
        const entier = (e) => { const b = e.getBoundingClientRect(); return b.top >= haut - 1 && b.bottom <= bas + 0.5 && [[b.left + 6, b.top + 3], [b.right - 6, b.top + 3], [b.left + 6, b.bottom - 3], [b.right - 6, b.bottom - 3]].every(([x, y]) => document.elementFromPoint(x, y) === e); };
        return { champ: entier(champ), garde: entier(garde), tiroir: Math.round(document.querySelector('.tiroir').getBoundingClientRect().height), max: document.querySelector('#jeu').style.getPropertyValue('--tiroir-max'), haut, bas, b: garde.getBoundingClientRect() };
      });
      verifier(r.champ && r.garde, `${ou} : le champ et « Garder » se voient et se touchent en entier (${JSON.stringify(r)})`);
    };
    const [nomDuFour, tailleAvant] = [() => nom(d.four), page.viewportSize()];
    for (const [l, h] of [[320, 568], [320, 640], [360, 640], [360, 780]]) for (const touches of [260, 300]) {
      const ou = `atelier dehors, ${l} × ${h}, clavier de ${touches}`;
      await page.setViewportSize({ width: l, height: h });
      await o.attendre(400);
      if (!(await page.locator('.atelier .nom-lieu').isVisible())) { await page.locator('.tete-atelier .titre-lieu').tap(); await o.attendre(400); }
      await voir(`${ou}, pas encore ouvert`);
      await page.locator('.atelier .nom-lieu').tap();
      await clavier(touches);
      await o.attendre(300);
      const dit = `Four ${l} ${h} ${touches}`;
      await page.locator('.atelier .nom-lieu').fill('');
      for (const c of dit) { await page.keyboard.type(c); await o.attendre(30); }
      await o.attendre(500);
      await voir(ou);
      if (touches === 300) await photo(`atelier-clavier-${l}-${h}`);
      // Un nom déjà pris : l'avis prend deux lignes de plus.
      await page.locator('.atelier .nom-lieu').fill('Halle 1');
      await o.attendre(300);
      await voir(`${ou}, avec un avis`);
      await page.locator('.atelier .nom-lieu').fill(dit);
      await o.attendre(300);
      if (touches === 260) { await lire(() => document.activeElement.blur()); await clavier(0); await o.attendre(500); await voir(`${ou}, refermé`); }
      await page.locator('.atelier .garder-nom').tap();
      await clavier(0);
      await o.attendre(500);
      verifier((await nomDuFour()) === dit, `${ou} : « Garder » garde le nom (${await nomDuFour()})`);
    }
    await page.setViewportSize(tailleAvant);
    await o.attendre(400);
    await page.locator('.tete-atelier .titre-lieu').tap();
    await o.attendre(400);
    await page.locator('.atelier .nom-lieu').fill('Le Four Banal');
  }
  await page.locator('.atelier .nom-lieu').press('Enter');
  await o.attendre(600);
  verifier(/^Le Four Banal\s+Four du village/.test(await page.locator('.tete-atelier').innerText()), `nommé, dans sa fenêtre (${await page.locator('.tete-atelier').innerText()})`);
  await photo('atelier-nomme');
  // Nommé, l'en-tête a une ligne de plus. Dans une longue liste (ici, une fenêtre raccourcie), ce que l'on amène en vue s'arrête quand même dessous.
  const cache = await lire(async () => {
    const [place, tete] = ['.tiroir > .place', '.tete-atelier'].map((x) => document.querySelector(x));
    place.style.maxHeight = '190px';
    for (let i = 0; i < 4; i++) await new Promise((r) => requestAnimationFrame(r));
    const b = [...document.querySelectorAll('.corps-atelier button')].find((x) => x.offsetParent);
    place.scrollTop = place.scrollHeight;
    b.scrollIntoView({ block: 'start' });
    const r = { dessous: Math.round(b.getBoundingClientRect().top - tete.getBoundingClientRect().bottom), tete: tete.offsetHeight, defile: place.scrollTop > 1 && place.scrollTop < place.scrollHeight - place.clientHeight - 1 };
    place.style.maxHeight = '';
    place.scrollTop = 0;
    return r;
  });
  verifier(cache.defile && cache.dessous >= -1, `rien ne passe sous l’en-tête d’un atelier nommé (${JSON.stringify(cache)})`);
  await page.keyboard.press('Escape');
  await lire(() => { const { session: s } = window.jeu; s.ouvrirConstruire('maison'); s.hauteur = 'poteaux'; s.placer({ genre: 'mur' }); });
  await o.autour(p(46.5, 7.5), 6);
  const maisons = () => lire(() => window.jeu.session.partie.monde.maisons.length);
  const deja = await maisons();
  for (const [x, y] of [[43, 4], [50, 4], [50, 11], [43, 11], [43, 4]]) await lire((q) => { const { session: s } = window.jeu; s.trace.toucher(s.camera.versEcran(q)); }, p(x, y));
  await o.attendre(500);
  const surLieu = page.locator('.question-lieu');
  verifier(!(await surLieu.isVisible()) && (await maisons()) === deja, 'un tracé ne demande rien, et n’est pas bâti');
  await t.main.clic('.outils .terminer');
  await o.attendre(400);
  verifier(/Effacer ce nom \?\s+Le nom « Le Four Banal » sera effacé\s+Oui/.test((await surLieu.innerText()).replace(/\u00a0/g, ' ')) && (await maisons()) === deja, `la question vient à « Bâtir » (${await surLieu.innerText()})`);
  await enEntier('.question-lieu', 'la question à « Bâtir »');
  verifier(await lire(() => { const [q, r] = ['.question-lieu', '.ligne-prix-k'].map((x) => document.querySelector(x)); if (!r?.offsetParent) return true; const [a, b] = [q.getBoundingClientRect(), r.getBoundingClientRect()]; return a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top; }), 'la question ne couvre pas le prix');
  await photo('batir-question');
  await taper(o, '.question-lieu .oui-cran');
  await o.attendre(400);
  verifier((await maisons()) === deja + 1 && (await nom(d.four)) === null, '« Oui » : la halle est commandée, et le nom effacé');
  await o.contexte.close();

  // Une famille logée : pas de Nommer sans pancarte.
  o = await paysNeuf(vue, 'lieux-famille', undefined, loge);
  ({ page, t, lire, photo } = o);
  await t.bouton('Agir', '.outils');
  const carte = page.locator('.carte-famille');
  await lire((x) => window.jeu.session.familles.ouvrir(x), famille);
  await o.attendre(800);
  verifier(!/Nommer/.test((await carte.innerText()).replace('Pour nommer', '')) && (await carte.locator('.poser-famille').count()) === 1, `pas de Nommer (${await carte.innerText()})`);
  await photo('logee-sans');
  await carte.locator('.poser-famille').scrollIntoViewIfNeeded();
  await t.toucher(await milieu('.poser-famille'));
  verifier(/près de la maison/.test(await o.bandeau()), 'la pancarte de leur maison est en main');
  const b = await lire(() => { const c = window.jeu.session.nommer.contours()[0]; const [x, y] = [c.map((q) => q.x), c.map((q) => q.y)]; return { x0: Math.min(...x), x1: Math.max(...x), y0: Math.min(...y), y1: Math.max(...y) }; });
  await poserIci({ x: (b.x0 + b.x1) / 2 + 1.3, y: b.y1 + 0.35 });
  await page.locator('.roulette .nom-lieu').fill('La Boulange');
  await t.toucher(await milieu('.roulette .garder-nom'));
  verifier(await lire((x) => Object.values(window.jeu.session.partie.etat.simulation.lieux.pancartes).some((l) => l.lieu === `maison/${x}` && l.nom === 'La Boulange'), vide), 'leur maison a son nom');
  await photo('leur-maison');
  await lire((x) => { window.jeu.session.roulette.fermer(); window.jeu.session.familles.ouvrir(x); }, famille);
  await o.attendre(800);
  await t.toucher(await milieu('.carte-famille .titre-lieu'));
  await o.attendre(700);
  verifier((await carte.locator('input:visible').count()) === 2, 'deux champs sur place');
  await enEntier('.carte-famille', 'les deux champs');
  await photo('leurs-noms');
  await carte.locator('input').first().fill('Durand');
  await t.toucher(await milieu('.noms-famille .garder-nom'));
  await o.attendre(800);
  verifier(/Les Durand/.test(await carte.innerText()) && /La Boulange/.test(await carte.innerText()), `les deux noms (${await carte.innerText()})`);
  await o.contexte.close();
  console.log(`Poser une pancarte, nommer, le même nom, la page Lieux, les noms en Regarder, enlever ; une famille logée (${vue}).`);
}

/** L'ordinateur seulement : la colonne des cinq boutons, les panneaux à sa gauche, et les fenêtres à côté de ce que l'on clique. */
async function barreOrdi(vue) {
  if (vue !== 'ordinateur') return;
  const v = await preparerVillage();
  const o = await paysNeuf(vue, 'barreordi', undefined, v.texte);
  const { page, lire, m, attendre, photo } = o;
  await lire(() => window.jeu.session.partie.reglerVitesse(0));
  const mode = async (c) => { await page.locator(`.modes [data-commande="${c}"]`).click(); await attendre(350); };
  /** Les cinq boutons sont là, à droite, au milieu, avec leur touche ; et ce qui est ouvert est à leur gauche, dans l'écran. */
  const controler = async (ou, panneau, choisi) => {
    const r = await lire(([sel, id]) => {
      const fautes = [];
      const boite = (e) => e.getBoundingClientRect();
      const [c, l] = [boite(document.querySelector('.modes')), [...document.querySelectorAll('.modes button')]];
      if (l.length !== 5 || Math.abs(c.right - innerWidth + 10) > 1 || Math.abs((c.top + c.bottom) / 2 - innerHeight / 2) > 1 || c.width > 100) fautes.push(`la colonne (${l.length}, ${JSON.stringify(c)})`);
      for (const b of l) {
        const q = boite(b);
        if (!b.contains(document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2))) fautes.push(`« ${b.textContent} » est couvert`);
        if (!/^[VECRM]$/.test(b.dataset.touche ?? '')) fautes.push(`« ${b.textContent} » sans sa touche`);
        if (id !== undefined && (b.getAttribute('aria-pressed') === 'true') !== (b.dataset.commande === id)) fautes.push(`« ${b.textContent} » ${b.getAttribute('aria-pressed')}`);
      }
      const vus = [...document.querySelectorAll('.bas, .plein')].filter((e) => e.offsetParent);
      if (!sel) { if (vus.length) fautes.push(`ouvert : ${vus[0].className}`); return fautes; }
      const e = vus.find((x) => x.matches(sel));
      if (vus.length !== 1 || !e) return [...fautes, `un seul panneau, ${sel} (${vus.map((x) => x.className)})`];
      const p = boite(e);
      if (p.left < 100 || p.right > c.left || p.top < 50 || p.bottom > innerHeight) fautes.push(`le panneau ${JSON.stringify(p)}`);
      for (const b of e.querySelectorAll('.tete button, .rangee button, header button, .onglets button')) if (b.offsetParent && (boite(b).right > p.right + 1 || b.scrollWidth > b.clientWidth + 1) && !b.closest('.catalogue .onglets')) fautes.push(`« ${b.textContent} » dépasse`);
      return fautes;
    }, [panneau, choisi]);
    verifier(!r.length, `${ou} : ${r.join(' ; ')}`);
  };
  const FENETRES = '.roulette, .carte-famille, .carte-rencontre';
  const fenetre = () => lire((s) => { const e = [...document.querySelectorAll(s)].find((x) => x.offsetParent); if (!e) return null; const [r, c] = [e.getBoundingClientRect(), document.querySelector('.modes').getBoundingClientRect()]; return { x: r.x, y: r.y, d: r.right, b: r.bottom, colonne: r.right > c.left && r.bottom > c.top && r.top < c.bottom }; }, FENETRES);
  for (const [l, h] of [[1024, 768], [1366, 768], [1920, 1080]]) {
    const ou = `${l} × ${h}`;
    await page.setViewportSize({ width: l, height: h });
    await page.mouse.move(l / 2, h / 2);
    await attendre(500);
    // À la souris : chaque mode, puis d'un panneau à l'autre sans rien refermer.
    await mode('outil.regarder');
    await controler(`${ou}, Regarder`, null, 'outil.regarder');
    await mode('construire');
    await controler(`${ou}, Construire`, '.bas', 'construire');
    await photo(`${l}-construire`);
    for (const x of ['dormir', 'champs', 'terrain', 'maison']) {
      await page.locator(`.sections-k [data-section="${x}"]`).click();
      await attendre(300);
      await controler(`${ou}, ${x}`, '.bas', 'construire');
    }
    // Un mur que l'on trace : sa ligne du prix et ses boutons sont dans le panneau, en entier.
    await page.keyboard.press('KeyB');
    await attendre(300);
    await controler(`${ou}, tracer un mur`, '.bas', 'construire');
    const ouvrage = await lire(() => { const p = document.querySelector('.bas').getBoundingClientRect(); return [...document.querySelectorAll('.ligne-prix-k, .outils[data-etage] .bi')].filter((e) => e.offsetParent).map((e) => { const r = e.getBoundingClientRect(); return r.left >= p.left && r.right <= p.right && r.top >= p.top && r.bottom <= p.bottom; }); });
    verifier(ouvrage.length >= 3 && ouvrage.every(Boolean), `${ou} : le prix et les boutons du mur sont dans le panneau (${ouvrage})`);
    await photo(`${l}-tracer`);
    await page.keyboard.press('Escape');
    await attendre(250);
    await mode('construire');
    if (await lire(() => !window.jeu.session.visite)) await mode('construire');
    await controler(`${ou}, retoucher Construire`, null, 'outil.agir');
    await mode('royaume');
    await controler(`${ou}, Royaume`, '.royaume', 'royaume');
    await photo(`${l}-royaume`);
    for (const [r, p] of [['Mon rang', 'Niveaux'], ['Domaine', 'Réserves'], ['Argent', 'Commerce']]) {
      await versPage(o, r, p);
      await controler(`${ou}, ${p}`, '.royaume', 'royaume');
      const large = await lire(() => { const c = document.querySelector('.royaume .contenu'); c.scrollTop = 1e5; return c.scrollWidth <= c.clientWidth + 1; });
      verifier(large, `${ou}, ${p} : rien ne dépasse de côté`);
    }
    await photo(`${l}-royaume-commerce`);
    await mode('menu');
    await controler(`${ou}, Menu`, '.bas', 'menu');
    await photo(`${l}-menu`);
    await page.locator('.menu .ligne-r', { hasText: 'Aide' }).locator('button').click();
    await attendre(350);
    await controler(`${ou}, Aide`, '.aide');
    await mode('royaume');
    await mode('royaume');
    await controler(`${ou}, retoucher Royaume`, null, 'outil.agir');
    // Au clavier.
    for (const [k, sel, id] of [['KeyV', null, 'outil.regarder'], ['KeyC', '.bas', 'construire'], ['Digit7', '.bas', 'construire'], ['KeyM', '.bas', 'menu'], ['KeyR', '.royaume', 'royaume'], ['Escape', null], ['KeyE', null, 'outil.agir']]) {
      await page.keyboard.press(k);
      await attendre(300);
      await controler(`${ou}, touche ${k}`, sel, id);
    }
    // Royaume ouvert, les cinq touches répondent encore ; dans un champ où l'on écrit, non.
    for (const [k, sel, id] of [['KeyV', null, 'outil.regarder'], ['KeyE', null, 'outil.agir'], ['KeyC', '.bas', 'construire'], ['KeyM', '.bas', 'menu'], ['KeyR', null, 'outil.agir']]) {
      await mode('outil.regarder');
      await mode('royaume');
      await page.keyboard.press(k);
      await attendre(300);
      await controler(`${ou}, touche ${k} depuis Royaume`, sel, id);
    }
    await page.keyboard.press('F1');
    await attendre(300);
    await page.locator('.aide input').fill('');
    await page.locator('.aide input').pressSequentially('mverc 13');
    verifier((await page.locator('.aide input').inputValue()) === 'mverc 13', `${ou} : on écrit dans un champ`);
    await controler(`${ou}, en écrivant`, '.aide');
    await mode('outil.agir');
    // Les fenêtres : un arbre et un voisin, amenés près des quatre bords, au clic simple et au clic droit.
    const la = await lire(() => {
      const { session: s } = window.jeu;
      const u = s.promeneur.ou();
      const chercher = (f) => { for (let r = 2; r < 70; r += 0.7) for (let a = 0; a < 6.28; a += 1 / r) { const q = { x: u.x + r * Math.cos(a), y: u.y + r * Math.sin(a) }; if (f(q)) return q; } return null; };
      s.camera.vue.echelle = 26;
      return [chercher((q) => s.recolte.sous(q, 0)?.sauvageId && !s.choseEn(q) && !s.familles.sous(q)), chercher((q) => !!s.familles.passantSous(q))];
    });
    verifier(la[0], 'un arbre');
    for (const c of la.filter(Boolean)) for (const [ex, ey] of [[60, h / 2], [l - 140, h / 2], [l / 2, 125], [l / 2, h - 25]]) for (const button of ['left', 'right']) {
      await lire(([p, x, y]) => { const { camera: k } = window.jeu.session; k.vue.echelle = 26; const q = k.versEcran(p); k.deplacer(x - q.x, y - q.y); }, [c, ex, ey]);
      await attendre(80);
      const q = await m(c.x, c.y);
      if (await lire((p) => document.elementFromPoint(p.x, p.y)?.tagName !== 'CANVAS', q)) continue;
      await page.mouse.click(q.x, q.y, { button });
      await attendre(260);
      const f = await fenetre();
      verifier(f && f.x >= 0 && f.y >= 0 && f.d <= l && f.b <= h && !f.colonne && !(q.x > f.x && q.x < f.d), `${ou}, clic ${button} en ${Math.round(q.x)}, ${Math.round(q.y)} : une fenêtre à côté (${JSON.stringify(f)})`);
      const entoure = await lire(({ x, y }) => window.jeu.session.affichage().marques.some((k) => k.style === 'selection' && Math.hypot(...['x', 'y'].map((a) => k.points.reduce((n, p) => n + p[a], 0) / k.points.length - { x, y }[a])) < 3), c);
      verifier(entoure, `${ou} : la chose cliquée reste entourée`);
      const vide = await lire(() => { for (let y = 160; y < innerHeight - 130; y += 30) for (let x = 330; x < innerWidth - 130; x += 30) if (document.elementFromPoint(x, y)?.tagName === 'CANVAS') return { x, y }; return null; });
      await page.mouse.click(vide.x, vide.y);
      await attendre(120);
      verifier(!(await fenetre()) && !(await lire(() => window.jeu.session.promeneur.but())), `${ou} : un clic à côté la ferme, et rien d’autre`);
    }
    // L'alerte grave, à côté de Royaume : elle se lit et se clique.
    await mode('royaume');
    await lire(() => { const { session: s } = window.jeu; s.recolte.attente = 1e9; s.recolte.offre = s.recolte.visiteur = s.recolte.lettre = null; s.recolte.grave = { id: 'loin:joueur', niveau: 'grave', phrase: 'Tu as faim, et tu es loin de tout.', ou: { x: 100, y: 100 }, court: { titre: 'Toi', etat: 'Faim, loin de tout' } }; s.version++; });
    await attendre(400);
    const lisible = await lire(() => [...document.querySelectorAll('.alerte-grave, .geste-alerte')].filter((e) => e.offsetParent).map((e) => { const r = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }));
    verifier(lisible.length === 2 && lisible.every(Boolean), `${ou} : l’alerte grave se voit à côté de Royaume (${lisible})`);
    await photo(`${l}-alerte`);
    await lire(() => { window.jeu.session.recolte.attente = 0; });
    await mode('royaume');
  }
  // La nuit.
  await lire(() => { const { partie } = window.jeu.session; const e = partie.etat; partie.vivre({ ...e, horloge: { ...e.horloge, heure: 23 } }); });
  await mode('royaume');
  await attendre(1600);
  await controler('la nuit', '.royaume', 'royaume');
  await photo('nuit');
  // Une fenêtre aussi basse qu'un téléphone couché garde l'ancienne barre.
  await page.setViewportSize({ width: 844, height: 390 });
  await attendre(400);
  verifier(await lire(() => !document.documentElement.classList.contains('bureau') && !document.querySelector('.modes') && document.querySelector('.royaume').getBoundingClientRect().width === innerWidth), 'en 844 × 390, l’ancienne présentation');
  await o.contexte.close();
  console.log('Ordinateur : la colonne, les panneaux et les fenêtres, en trois tailles d’écran.');
}

/** Les raccourcis, un par un, au vrai navigateur : sur un clavier français puis canadien, dans chaque mode ; rien ne se dépense ni ne s'enlève. */
async function touchesOrdi(vue) {
  if (vue !== 'ordinateur') return;
  const v = await preparerVillage();
  for (const [nom, langue] of [['azerty', 'fr-FR'], ['qwerty', 'fr-CA']]) {
    const o = await paysNeuf(vue, 'touches', undefined, v.texte);
    const { page, lire, attendre, photo, contexte } = o;
    const azerty = nom === 'azerty';
    const cdp = await contexte.newCDPSession(page);
    const RANGEE = azerty ? ['à', '&', 'é', '"', "'", '(', '-', 'è', '_', 'ç'] : ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
    const [ICI, LA] = [{ a: 'KeyQ', q: 'KeyA', z: 'KeyW', w: 'KeyZ', m: 'Semicolon' }, { a: 'KeyA', q: 'KeyQ', z: 'KeyZ', w: 'KeyW', m: 'KeyM' }];
    /** Une vraie touche : ce qu'elle écrit, et sa place. `fois` : gardée enfoncée. */
    const presser = async (k, { maj = false, ctrl = false, fois = 1 } = {}) => {
      const lettre = /^[a-z]$/.test(k);
      const chiffre = /^\d$/.test(k);
      const signes = { '+': ['=', 'Equal'], '-': [azerty ? ')' : '-', 'Minus'], ',': [azerty ? ';' : ',', 'Comma'], '.': [azerty ? ':' : '.', 'Period'], ' ': [' ', 'Space'] };
      const [key, code] = lettre ? [maj ? k.toUpperCase() : k, (azerty ? ICI : LA)[k] ?? `Key${k.toUpperCase()}`] : chiffre ? [RANGEE[+k], `Digit${k}`] : signes[k] ?? [k, k];
      const vk = { Enter: 13, Escape: 27, Tab: 9, Space: 32, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Home: 36, Delete: 46 }[code] ?? (lettre ? k.toUpperCase().charCodeAt(0) : 0);
      const e = { key, code, windowsVirtualKeyCode: vk, modifiers: (maj ? 8 : 0) + (ctrl ? 2 : 0) };
      const texte = ctrl ? undefined : key === 'Enter' ? '\r' : key.length === 1 ? key : undefined;
      for (let i = 0; i < fois; i++) await cdp.send('Input.dispatchKeyEvent', { type: texte ? 'keyDown' : 'rawKeyDown', ...(texte && { text: texte }), autoRepeat: i > 0, ...e });
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...e });
      await attendre(170);
    };
    const jeu = () => lire(() => { const { session: s } = window.jeu; const { vue: c } = s.camera; return { outil: s.outil, tiroir: s.tiroir, vitesse: s.partie.etat.horloge.vitesse, main: s.main?.genre ?? null, cx: c.cx, cy: c.cy, echelle: c.echelle, royaume: !!document.querySelector('.royaume:not([hidden])'), aide: !!document.querySelector('.aide:not([hidden])'), aimant: s.aimant }; });
    /** Ce qui ne doit jamais bouger sans que l'on ait dit oui. */
    const compte = () => lire(() => { const { etat: e } = window.jeu.session.partie; const m = e.simulation; return JSON.stringify([m.pieces, m.stocks.map((x) => x.contenu), e.meubles.length, e.exterieurs.length, e.maisons.length, m.taches.length, m.familles.familles.length, m.personnes.length, m.chantiers.length, e.traces.length]); });
    const mode = async (id) => { await page.locator(`.modes [data-commande="${id}"]`).click(); await attendre(250); };
    const calme = () => lire(() => { const { session: s } = window.jeu; s.partie.reglerVitesse(0); s.recolte.attente = 1e9; });
    await calme();

    // Le navigateur ne dit pas ce qui est gravé : la langue le devine, et la première lettre écrite le corrige.
    await lire(async (l) => { Object.defineProperty(navigator, 'keyboard', { value: undefined, configurable: true }); Object.defineProperty(navigator, 'language', { value: l, configurable: true }); }, langue);
    await presser(azerty ? 'z' : 'w');
    const graves = await lire(() => [...document.querySelectorAll('.modes [data-touche]')].map((b) => b.dataset.touche).join(''));
    verifier(graves === 'VECRM', `${nom} : les cinq touches sur leurs boutons (${graves})`);

    // Les cinq modes.
    for (const [k, quoi] of [['v', { outil: 'regarder' }], ['c', { tiroir: 'construire' }], ['m', { tiroir: 'menu' }], ['e', { outil: 'agir', tiroir: null }], ['r', { royaume: true }]]) {
      await presser(k);
      const e = await jeu();
      verifier(Object.entries(quoi).every(([x, y]) => e[x] === y), `${nom}, ${k} : ${JSON.stringify(e)}`);
    }

    // Le temps, partout : sur la carte, dans Royaume, le Menu et l'Aide.
    for (const ou of ['agir', 'royaume', 'menu', 'aide', 'catalogue']) {
      await mode('outil.agir');
      if (ou === 'royaume') await presser('r');
      if (ou === 'menu') await presser('m');
      if (ou === 'aide') await presser('F1');
      if (ou === 'catalogue') await presser('c', { maj: true });
      for (const [k, x] of [['1', 1], ['2', 2], ['3', 3], ['4', 5], ['5', 10], [',', 5], ['.', 10]]) {
        await presser(k);
        const { vitesse } = await jeu();
        verifier(vitesse === x, `${nom}, ${ou}, touche ${k} : vitesse ${vitesse}`);
      }
      await presser('1');
      await presser(' ');
      verifier((await jeu()).vitesse === 0, `${nom}, ${ou} : Espace met en pause`);
      await presser(' ');
      verifier((await jeu()).vitesse === 1, `${nom}, ${ou} : Espace relance`);
      await calme();
      if (azerty && (ou === 'aide' || ou === 'menu')) await photo(ou);
      if (ou === 'aide' || ou === 'catalogue') await presser('Escape');
    }

    // La carte, seule puis à côté de Royaume.
    for (const ou of ['outil.agir', 'royaume']) {
      await mode('outil.agir');
      if (ou === 'royaume') await presser('r');
      await lire(() => { window.jeu.session.camera.vue.echelle = 24; });
      const tenir = async (code) => { const a = await jeu(); await page.keyboard.down(code); await attendre(350); await page.keyboard.up(code); await attendre(350); const b = await jeu(); return { x: b.cx - a.cx, y: b.cy - a.cy }; };
      const [g, d, h, b] = [await tenir('KeyA'), await tenir('KeyD'), await tenir('KeyW'), await tenir('KeyS')];
      verifier(g.x < -0.3 && d.x > 0.3 && h.y < -0.3 && b.y > 0.3, `${nom}, ${ou} : la main gauche bouge la carte (${JSON.stringify([g, d, h, b])})`);
      const avant = (await jeu()).echelle;
      await presser('+'); await presser('+'); await attendre(500);
      const pres = (await jeu()).echelle;
      await presser('-'); await presser('-'); await presser('-'); await attendre(500);
      verifier(pres > avant * 1.1 && (await jeu()).echelle < pres * 0.8, `${nom}, ${ou} : + approche, la touche d’à côté éloigne`);
      await presser('j'); await attendre(700);
      const pas = await lire(() => { const { session: s } = window.jeu; const p = s.camera.versEcran(s.promeneur.ou()); const z = s.camera.zone; return p.x > z.x0 && p.x < z.x1 && p.y > z.y0 && p.y < z.y1; });
      verifier(pas, `${nom}, ${ou} : J retrouve le personnage`);
      await presser('j', { maj: true }); await attendre(700);
    }
    // Royaume : ses pages aux flèches.
    const page0 = await lire(() => document.querySelector('.royaume .contenu').innerText.slice(0, 200));
    await presser('ArrowRight'); await attendre(300);
    const page1 = await lire(() => document.querySelector('.royaume .contenu').innerText.slice(0, 200));
    await presser('ArrowLeft'); await attendre(300);
    verifier(page0 !== page1, `${nom} : → tourne la page de Royaume`);

    // Une question : Échap dit non, Entrée dit oui, une seule fois même gardée enfoncée.
    /** Tourne les pages jusqu'à un bouton qui demande « Oui », et le touche. */
    const poser = async () => {
      for (let i = 0; i < 26; i++) {
        const la = await lire(async () => {
          const dort = () => new Promise((f) => setTimeout(f, 60));
          for (let k = 0; k < 12; k++) { const p = document.querySelector('.royaume .rangee-r[aria-expanded="false"]'); if (!p) break; p.click(); await dort(); }
          for (const cle of [...document.querySelectorAll('.royaume .geste-r:not(:disabled)')].filter((b) => /Renvoyer|Acheter|Payer|Commander|Effacer|Donner|Conclure|Faire grâce/.test(b.textContent)).map((b) => b.dataset.cle)) {
            [...document.querySelectorAll('.royaume [data-cle]')].find((b) => b.dataset.cle === cle)?.click();
            await dort();
            const q = document.querySelector('.royaume .question-std [data-cle^="oui/"]:not(:disabled)');
            if (q) { q.scrollIntoView({ block: 'center' }); return q.dataset.cle.slice(4); }
          }
          return null;
        });
        if (la) return la;
        await presser(i < 13 ? 'ArrowRight' : 'ArrowLeft');
        await attendre(250);
      }
      return null;
    };
    await mode('outil.agir'); await presser('r');
    const cle = await poser();
    verifier(cle, `${nom} : une question « Oui » trouvée dans Royaume`);
    verifier(JSON.parse(await compte())[0] > 0 && JSON.parse(await compte())[1].length > 0, `${nom} : les pièces et les réserves sont bien comptées`);
    const entier = () => lire(() => JSON.stringify(window.jeu.session.partie.etat.simulation));
    const [avantQ, avantE] = [await compte(), await entier()];
    await presser('Escape');
    verifier(!(await page.locator('.royaume .question-std').count()) && (await jeu()).royaume && (await compte()) === avantQ && (await entier()) === avantE, `${nom} : Échap dit non, Royaume reste ouvert`);
    await page.locator(`.royaume [data-cle="${cle}"]`).first().click(); await attendre(200);
    await lire(() => { window.oui = 0; document.addEventListener('click', (e) => { if (e.target.closest('[data-cle^="oui/"]')) window.oui++; }, true); });
    await presser('Enter', { fois: 6 });
    verifier((await entier()) !== avantE, `${nom} : oui a bien été fait (${cle})`);
    verifier((await lire(() => window.oui)) === 1 && !(await page.locator('.royaume .question-std').count()), `${nom} : Entrée dit oui, une seule fois (${await lire(() => window.oui)})`);
    await presser('Escape');

    // Un petit menu : les flèches, Entrée, Échap ; Espace reste au temps.
    await mode('outil.agir');
    const arbre = await lire(() => { const { session: s } = window.jeu; const u = s.promeneur.ou(); for (let r = 3; r < 70; r += 0.7) for (let a = 0; a < 6.28; a += 1 / r) { const q = { x: u.x + r * Math.cos(a), y: u.y + r * Math.sin(a) }; if (s.recolte.sous(q, 0)?.sauvageId && !s.choseEn(q) && !s.familles.sous(q)) { s.camera.vue.echelle = 26; const p = s.camera.versEcran(q); s.camera.deplacer(600 - p.x, 380 - p.y); return q; } } return null; });
    const pa = await o.m(arbre.x, arbre.y);
    await page.mouse.move(pa.x, pa.y); await attendre(120);
    const avantM = await compte();
    await presser('Enter'); await attendre(250);
    const visee = () => lire(() => { const { roulette: r } = window.jeu.session; return r.ouverte ? r.visee?.id ?? '' : null; });
    const premiere = await visee();
    verifier(premiere !== null, `${nom} : Entrée ouvre ce que l’on peut faire sous la souris`);
    await presser('ArrowDown');
    verifier((await visee()) !== premiere, `${nom} : ↓ passe au choix suivant`);
    await presser('ArrowUp');
    await presser(' ');
    verifier((await visee()) === premiere && (await jeu()).vitesse > 0, `${nom} : Espace relance le temps sans rien lancer`);
    await calme();
    await presser('Escape');
    verifier((await visee()) === null, `${nom} : Échap le referme`);
    verifier(JSON.parse(await compte())[5] === JSON.parse(avantM)[5], `${nom} : rien n’a été commandé`);

    // Construire : les sections, puis ce que l'on prend en main.
    for (const [k, ids] of [['6', ['maison']], ['7', ['dormir']], ['7', ['manger']], ['8', ['ateliers', 'champs', 'betes', 'arbres']], ['9', ['zones', 'terrain']]]) {
      await presser(k);
      const s = await lire(() => window.jeu.session.construire.section);
      verifier(ids.includes(s), `${nom}, touche ${k} : la section ${s}`);
    }
    for (const [k, genre] of [['b', 'mur'], ['o', 'sol'], ['p', 'ouverture'], ['n', 'ouverture']]) {
      await presser('b');
      await presser(k);
      verifier((await jeu()).main === genre, `${nom}, touche ${k} : ${(await jeu()).main} en main`);
      await presser('Escape'); await presser('Escape');
    }
    const aimant = (await jeu()).aimant;
    await presser('k');
    verifier((await jeu()).aimant !== aimant, `${nom} : K change l’aimant`);
    await presser('k');

    // Tout le clavier, dans chaque mode : rien ne se dépense, ne se bâtit ni ne s'enlève. Le temps est arrêté ; Entrée est à part.
    const tout = [...'abcdefghijklmnopqrstuvwxyz', '0', '6', '7', '8', '9', '+', '-', 'Tab', 'Delete', 'Home', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
    for (const depart of ['outil.agir', 'outil.regarder', 'construire', 'royaume', 'menu']) {
      await mode('outil.agir');
      if (depart !== 'outil.agir') await mode(depart);
      const avantT = await compte();
      for (const maj of [false, true]) for (const k of tout) {
        await presser(k, { maj, fois: 2 });
        if ((await compte()) !== avantT) erreurs.push(`touches ${nom}, ${depart} : ${maj ? 'Maj+' : ''}${k} a changé quelque chose`);
        // On revient d'où l'on vient quand la touche a changé de mode.
        const e = await jeu();
        const la = depart === 'royaume' ? e.royaume : depart === 'menu' ? e.tiroir === 'menu' : depart === 'construire' ? e.tiroir === 'construire' : `outil.${e.outil}` === depart && !e.royaume && !e.tiroir && !e.aide;
        if (!la) { await lire(() => window.jeu.session.partie.reglerVitesse(0)); for (let i = 0; i < 4 && !(await page.locator('.modes').isVisible()); i++) await presser('Escape'); await mode('outil.agir'); if (depart !== 'outil.agir') await mode(depart); }
      }
    }

    // Au clavier seul : Tab va d'un bouton à l'autre, Entrée et Espace appuient sur celui que l'on a choisi.
    await mode('outil.agir');
    await lire(() => document.querySelector('.modes [data-commande="menu"]').focus());
    await presser(' ');
    verifier((await jeu()).tiroir === 'menu' && (await jeu()).vitesse === 0, `${nom} : Espace appuie sur le bouton choisi, sans toucher au temps`);
    await lire(() => document.querySelector('.modes [data-commande="construire"]').focus());
    await presser('Enter');
    verifier((await jeu()).tiroir === 'construire', `${nom} : Entrée aussi`);
    await lire(() => document.querySelector('.modes [data-commande="outil.regarder"]').focus());
    const chez = () => lire(() => document.activeElement?.dataset?.commande ?? document.activeElement?.tagName);
    const [un] = [await chez()];
    await presser('Tab');
    verifier((await chez()) !== un, `${nom} : Tab passe au bouton suivant (${await chez()})`);

    // L'alerte.
    const loin = { x: 60, y: 60 };
    for (const ou of ['outil.agir', 'royaume']) {
      await mode('outil.agir');
      await presser('v', { maj: true });
      verifier((await jeu()).outil === 'agir', `${nom} : sans alerte, Maj+V ne change rien`);
      if (ou === 'royaume') await presser('r');
      await lire((p) => { const { session: s } = window.jeu; s.recolte.attente = 1e9; s.recolte.montrerLaPire = () => {}; s.recolte.grave = { id: 'loin:joueur', niveau: 'grave', phrase: 'Tu as faim, et tu es loin de tout.', ou: p, court: { titre: 'Toi', etat: 'Faim, loin de tout' } }; s.version++; }, loin);
      await presser('v', { maj: true });
      await attendre(900);
      const vu = await lire((q) => { const { camera: k } = window.jeu.session; const p = k.versEcran(q); return { x: p.x, y: p.y, z: k.zone, royaume: !!document.querySelector('.royaume:not([hidden])') }; }, loin);
      verifier(!vu.royaume && vu.x > vu.z.x0 && vu.x < vu.z.x1 && vu.y > vu.z.y0 && vu.y < vu.z.y1, `${nom}, ${ou} : Maj+V va voir l’alerte (${JSON.stringify(vu)})`);
      await lire(() => { window.jeu.session.recolte.grave = null; });
    }
    // Entrée gardée enfoncée sur un bouton choisi au clavier : un seul appui.
    await mode('outil.agir');
    await lire(() => { window.clics = 0; const b = document.querySelector('.modes [data-commande="menu"]'); b.addEventListener('click', () => window.clics++); b.focus(); });
    await presser('Enter', { fois: 7 });
    verifier((await lire(() => window.clics)) === 1, `${nom} : Entrée gardée enfoncée appuie une fois (${await lire(() => window.clics)})`);
    await o.contexte.close();
  }
  console.log('Touches : modes, temps, carte, Royaume, questions, petits menus et Construire, sur clavier français et canadien.');
}

/** « Aujourd'hui » et les champs : ce qui pousse tient en une ligne ; ce qui est mûr, étouffé ou pris par le gel se montre seul. */
async function champsDuJour(vue) {
  const v = await preparerVillage();
  const o = await paysNeuf(vue, 'champsdujour', undefined, v.texte);
  const { page, lire, attendre, photo } = o;
  await lire(() => { window.jeu.session.partie.reglerVitesse(0); window.jeu.session.recolte.attente = 1e9; });
  const royaume = page.locator('.royaume');
  /** Ces champs-là seulement ; `plus` : tant de jours plus tard dans l'année qu'au départ (Été 6). */
  const depart = await lire(() => window.jeu.session.partie.etat.horloge.jour);
  const semer = async (l, plus = 0) => {
    await lire(([champs, j]) => {
      const { partie } = window.jeu.session;
      const { monde: e } = partie;
      const s = e.simulation;
      const p0 = s.personnes.find((p) => p.id === 'joueur');
      const parcelles = champs.map((x, i) => ({ priorite: 2, culture: 'raves', cases: Array.from({ length: 24 }, (_, k) => ({ x: Math.floor(p0.x) + 12 + (k % 6) + 0.5, y: Math.floor(p0.y) + 8 * i + Math.floor(k / 6) + 0.5 })), x: Math.floor(p0.x) + 15, y: Math.floor(p0.y) + 8 * i + 2, surface: 24, sol: 1, phase: 'pousse', depuis: s.pas - 3 * 1440, fait: 0, graines: 0, croissance: 0.45, herbes: 0, soin: 1, ...x, id: `essai-${i}` }));
      partie.vivre({ ...e, horloge: { ...e.horloge, jour: j }, simulation: { ...s, parcelles } });
    }, [l, depart + plus]);
    if (await royaume.isVisible()) { await royaume.locator('.retour').first().click(); await attendre(250); }
    await lire(() => window.jeu.session.ouvrirRoyaume('Aujourd’hui'));
    await attendre(500);
  };
  const net = (x) => x.replace(/[\u00a0\u202f]/g, ' ');
  const rangee = (cle) => royaume.locator(`[data-cle="rangee/${cle}"]`);
  const seuls = () => royaume.locator('[data-cle^="ouvrage/essai-"]').count();
  const tailles = o.ordi ? [[1366, 768], [1920, 1080]] : vue === 'paysage' ? [[780, 360], [568, 320]] : [[360, 780], [320, 640]];
  for (const [l, haut] of tailles) {
    await page.setViewportSize({ width: l, height: haut });
    await attendre(400);
    const ou = `${l}x${haut}`;
    const tient = async (quoi) => {
      const mal = await lire(() => { const c = document.querySelector('.royaume .contenu'); return [...(c.scrollWidth > c.clientWidth + 1 ? ['la page'] : []), ...[...c.querySelectorAll('.rangee-r, .ligne-r')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (e.scrollWidth > e.clientWidth + 1 || r.right > innerWidth + 0.5 || (e.matches('button') && r.height < 43.5)); }).map((e) => e.textContent.slice(0, 50))]; });
      verifier(!mal.length, `${ou}, ${quoi} : tout tient (${mal})`);
    };
    await semer([]);
    verifier(!(await rangee('champs').count()) && !(await seuls()), `${ou} : sans champ, rien`);
    await semer([{}]);
    verifier(/^1 champ pousse : mûr dans \d+ jours?$/.test(net(await rangee('champs').innerText()).trim()), `${ou}, un champ : ${await rangee('champs').innerText()}`);
    await semer([{}, {}, {}, {}]);
    verifier(/^4 champs poussent : le premier sera mûr dans \d+ jours?$/.test(net(await rangee('champs').innerText()).trim()) && !(await seuls()), `${ou}, quatre champs : ${await rangee('champs').innerText()}`);
    await rangee('champs').scrollIntoViewIfNeeded();
    await tient('replié');
    await photo(`${l}-quatre`);
    await rangee('champs').click(); await attendre(250);
    verifier((await seuls()) === 4 && /Champ de raves[\s\S]*Mûr dans \d+ jours? environ/.test(net(await royaume.innerText())), `${ou} : ouverte, le détail de chacun`);
    await tient('ouvert');
    await royaume.locator('[data-cle="ouvrage/essai-3"]').scrollIntoViewIfNeeded();
    await photo(`${l}-ouvert`);
    await rangee('champs').click(); await attendre(200);
    await semer([{}, { phase: 'mure', culture: 'herbes', croissance: 1 }, {}]);
    verifier((await seuls()) === 1 && /Mûr : à moissonner/.test(net(await royaume.innerText())) && /^2 champs poussent/.test(net(await rangee('champs').innerText())), `${ou} : un mûr parmi trois, en haut`);
    verifier(await lire(() => document.querySelector('[data-cle="ouvrage/essai-1"]').getBoundingClientRect().top < document.querySelector('[data-cle="rangee/champs"]').getBoundingClientRect().top || innerWidth > 700), `${ou} : le mûr est au-dessus`);
    await tient('un mûr');
    await royaume.locator('.contenu').evaluate((e) => { e.scrollTop = 0; });
    await photo(`${l}-mur`);
    await semer([{ croissance: 0.95 }, { herbes: 0.8 }, { culture: 'ble', croissance: 0.05 }], 14);
    verifier(/L’herbe l’étouffe/.test(net(await royaume.innerText())) && /Le gel viendra avant qu’il soit mûr/.test(net(await royaume.innerText())), `${ou} : l’herbe et le gel se disent (${net(await royaume.innerText()).slice(-500)})`);
    await tient('gel');
    // « Voir » mène au champ.
    await semer([{}, {}]);
    await rangee('champs').click(); await attendre(200);
    await royaume.locator('[data-cle="ouvrage/essai-1"]').click(); await attendre(900);
    const la = await lire(() => { const { session: s } = window.jeu; const c = s.partie.etat.simulation.parcelles[1]; const p = s.camera.versEcran(c); const z = s.camera.zone; return p.x > z.x0 && p.x < z.x1 && p.y > z.y0 && p.y < z.y1; });
    verifier(la, `${ou} : « Voir » montre le champ`);
  }
  await o.contexte.close();
  console.log(`« Aujourd’hui » : les champs en une ligne (${vue}).`);
}

/** La fiche « Moi » sur la carte : l'en-tête serré, quatre rangées, rien de coupé, même avec une longue explication ou le texte agrandi. */
async function ficheMoi(vue) {
  const v = await preparerVillage();
  const o = await paysNeuf(vue, 'fichemoi', undefined, v.texte);
  const { page, lire, attendre, photo } = o;
  await lire(() => { const { session: s } = window.jeu; s.partie.reglerVitesse(0); s.recolte.attente = 1e9; s.recolte.offre = s.recolte.visiteur = s.recolte.lettre = s.recolte.grave = null; s.changerOutil('agir'); });
  const tailles = o.ordi ? [[1366, 768]] : vue === 'paysage' ? [[780, 360], [568, 320]] : [[360, 780], [320, 640]];
  const TEXTES = [['Dort dans son lit', ''], ['Attend du travail', 'Tiens le doigt sur un arbre ou un champ'], ['Reprend dans un instant', 'Couper : chêne'], ['Attend', 'Il fait nuit : il reprendra au matin'], ['Reste un moment', 'Reste un moment auprès du marchand, puis reprend']];
  const lue = () => lire(() => {
    const c = document.querySelector('.carte-file');
    const h = (e) => e.getBoundingClientRect();
    const [b, corps] = [h(c), c.querySelector('.corps-file')];
    const croix = c.querySelector('.fermer');
    const dessin = h(croix.querySelector('.icone'));
    return {
      haut: Math.round(b.height), tete: Math.round(h(c.querySelector('.moment-bulle')).height), rangees: [...corps.querySelectorAll('.ligne-bulle')].map((e) => Math.round(h(e).height)),
      dehors: b.left < 0 || b.top < 0 || b.right > innerWidth || b.bottom > h(document.querySelector('.modes, .bas .outils')).top + (document.documentElement.classList.contains('bureau') || innerWidth > innerHeight ? 1e4 : 0) || b.bottom > innerHeight, defile: corps.scrollHeight > corps.clientHeight + 1,
      coupes: [...c.querySelectorAll('b, em, span')].filter((e) => e.clientWidth > 1 && (e.scrollWidth > e.clientWidth + 1 || h(e).right > b.right)).map((e) => e.textContent),
      sous: [...c.querySelectorAll('.moment-bulle b, .moment-bulle em')].some((e) => h(e).right > dessin.left - 2 && h(e).bottom > dessin.top), croix: [h(croix).width, h(croix).height],
    };
  });
  for (const [l, haut] of tailles) {
    await page.setViewportSize({ width: l, height: haut });
    await attendre(400);
    for (const zoom of [1, 1.3]) {
      await lire(() => window.jeu.session.montrerFile(false));
      await attendre(200);
      await lire(() => window.jeu.session.montrerFile(true));
      await page.locator('.carte-file').waitFor({ timeout: 6000 });
      await attendre(700);
      for (const [i, [titre, dit]] of TEXTES.entries()) {
        // Les mots de l'en-tête, tels qu'ils peuvent s'écrire ; `zoom` : le texte agrandi par le téléphone.
        await lire(([t, d, z]) => {
          const m = document.querySelector('.carte-file .mots-bulle');
          m.querySelector('b').textContent = t;
          m.querySelector('.part-bulle')?.remove();
          let e = m.querySelector('em');
          if (!e) { e = document.createElement('em'); m.append(e); }
          e.textContent = d;
          e.hidden = !d;
          if (!d) e.remove();
          if (z !== 1) for (const x of document.querySelectorAll('.carte-file b, .carte-file em, .carte-file span')) { if (!x.dataset.z) x.dataset.z = getComputedStyle(x).fontSize; x.style.fontSize = `${parseFloat(x.dataset.z) * z}px`; }
        }, [titre, dit, zoom]);
        const r = await lue();
        const ou = `${l}x${haut}, « ${titre} »${zoom === 1 ? '' : ', texte agrandi'}`;
        verifier(!r.dehors && !r.coupes.length && !r.sous, `${ou} : entière, rien de coupé (${JSON.stringify(r)})`);
        verifier(r.croix.every((x) => x >= 44), `${ou} : la croix se touche (${r.croix})`);
        if (zoom === 1) {
          verifier(r.rangees.length === 4 && r.rangees.every((x) => x === 42) && r.tete <= (dit.length > 24 ? 54 : 40), `${ou} : l’en-tête serré, quatre rangées (${JSON.stringify(r)})`);
          verifier(!r.defile, `${ou} : tout se voit sans défiler`);
          if (!i) verifier(r.haut === 211, `${ou} : ${r.haut} pixels de haut`);
        }
        if (l === tailles[0][0] && (i < 2 || i === 4)) await photo(`${zoom === 1 ? '' : 'agrandi-'}${i}`);
      }
    }
  }
  await o.contexte.close();
  console.log(`La fiche « Moi », serrée (${vue}).`);
}

/** Les fenêtres qui défilent : jamais sur les barres, 49 % de l'écran au plus (couché : entre les barres), le titre en place, un fondu et un petit trait là où il reste à voir, deux lignes au plus par rangée. */
async function defilantes(vue) {
  const v = await preparerVillage();
  const o = await paysNeuf(vue, 'defilantes', undefined, v.texte);
  const { page, lire, attendre, photo } = o;
  await lire(() => {
    const { session: s } = window.jeu;
    const { partie } = s;
    partie.reglerVitesse(0); s.recolte.attente = 1e9; s.recolte.offre = s.recolte.visiteur = s.recolte.lettre = s.recolte.grave = null; s.changerOutil('agir');
    const e = partie.monde;
    const u = s.promeneur.ou();
    const [x, y] = [Math.floor(u.x), Math.floor(u.y)];
    partie.vivre({ ...e, simulation: { ...e.simulation, parcelles: [{ id: 'essai-0', priorite: 2, culture: 'raves', cases: Array.from({ length: 24 }, (_, k) => ({ x: x + 6 + (k % 6) + 0.5, y: y + Math.floor(k / 6) + 0.5 })), x: x + 9, y: y + 2, surface: 24, sol: 1, phase: 'friche', depuis: e.simulation.pas - 1440, fait: 0, graines: 0, croissance: 0, herbes: 0, soin: 1 }] } });
  });
  const mesurer = (fenetre, contenu) => lire(([a, b]) => {
    const vus = (x) => [...document.querySelectorAll(x)].filter((e) => e.offsetParent && e.getBoundingClientRect().height > 2);
    const [f, c] = [vus(a).at(-1), vus(b).at(-1)];
    if (!f || !c) return null;
    const r = f.getBoundingClientRect();
    const sur = (x) => vus(x).some((e) => { const q = e.getBoundingClientRect(); return !f.contains(e) && Math.min(r.right, q.right) - Math.max(r.left, q.left) > 1 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 1; });
    const fil = f.querySelector('.fil-suite');
    const { roulette: ro } = window.jeu.session;
    const reste = c.classList.contains('fenetre-crans') ? ro.defilMax : c.scrollHeight - c.clientHeight;
    return {
      part: Math.round((1000 * r.height) / innerHeight) / 10, barres: sur('.haut > *') || sur('.bas .outils') || sur('.modes'), dehors: r.top < 0 || r.left < 0 || r.bottom > innerHeight + 0.5 || r.right > innerWidth + 0.5, reste: Math.round(reste),
      fondu: [c.classList.contains('suite-avant'), c.classList.contains('suite-apres')], fil: !!fil && !fil.hidden && fil.getBoundingClientRect().height > 20,
      // Une rangée tient deux lignes de texte : au-delà de 56 pixels, il y en a une troisième.
      hautes: [...f.querySelectorAll('.cran')].filter((e) => e.offsetParent && e.getBoundingClientRect().height > 56).map((e) => e.textContent),
      coupes: [...f.querySelectorAll('.cran b, .cran em, .cran span, .legende-crans span')].filter((e) => e.offsetParent && e.clientWidth > 1 && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent),
    };
  }, [fenetre, contenu]);
  const juger = async (ou, quoi, fenetre, contenu, couche) => {
    const r = await mesurer(fenetre, contenu);
    verifier(r, `${ou} : ${quoi} s’ouvre`);
    verifier(!r.barres && !r.dehors, `${ou} : ${quoi}, sur aucune barre (${JSON.stringify(r)})`);
    if (!couche) verifier(r.part <= 49.2, `${ou} : ${quoi}, la moitié de l’écran au plus (${r.part} %)`);
    verifier(!r.hautes.length && !r.coupes.length, `${ou} : ${quoi}, deux lignes au plus, rien de coupé (${JSON.stringify(r)})`);
    verifier(r.reste > 4 ? r.fondu[1] && !r.fondu[0] && r.fil : !r.fondu[1] && !r.fil, `${ou} : ${quoi}, le fondu et le petit trait disent s’il reste à voir (${JSON.stringify(r)})`);
    return r;
  };
  const fermer = async () => { await lire(() => { const { session: s } = window.jeu; s.roulette.fermer(); s.montrerFile(false); s.ouvrir(null); }); await attendre(350); };
  for (const [l, haut] of o.ordi ? [[1366, 768], [1024, 600]] : vue === 'paysage' ? [[780, 360], [844, 390]] : [[360, 780], [320, 640]]) {
    await page.setViewportSize({ width: l, height: haut });
    await attendre(500);
    const ou = `${l}x${haut}`;
    const couche = l > haut && !o.ordi;
    // Le champ en haut, au milieu, en bas de l'écran.
    for (const y of [0.25, 0.5, 0.8]) {
      await fermer();
      await lire((y) => { const { session: s } = window.jeu; const c = s.partie.etat.simulation.parcelles[0]; s.camera.vue.echelle = 22; const q = s.camera.versEcran(c); s.camera.deplacer(innerWidth * 0.45 - q.x, innerHeight * y - q.y); s.recolte.derouler({ parcelleId: c.id }, c, s.camera.versEcran(c), false); }, y);
      await attendre(450);
      await lire(() => window.jeu.session.roulette.lancer('changer'));
      await attendre(600);
      const r = await juger(ou, `les cultures, champ à ${y}`, '.roulette', '.fenetre-crans', couche);
      const dit = await lire(() => { const { roulette: r } = window.jeu.session; const c = r.crans; return { tout: !c.some((x) => x.reste), trait: c.filter((x) => x.trait).length, legende: document.querySelector('.legende-crans')?.textContent, pastilles: document.querySelectorAll('.roulette .saisons-cran').length }; });
      verifier(dit.tout && dit.trait === 1 && /printemps.*été.*automne/.test(dit.legende ?? '') && dit.pastilles > 2 && r.reste > 40, `${ou} : toutes les cultures, un trait, la légende des saisons (${JSON.stringify(dit)})`);
      if (y !== 0.5) continue;
      await photo(`${ou}-cultures`);
      // Jusqu'au bout : le titre ne bouge pas, le fondu passe en haut.
      const tete = await page.locator('.tete-roulette').boundingBox();
      await lire(() => window.jeu.session.roulette.tirer(0, -9999));
      await attendre(400);
      const bout = await mesurer('.roulette', '.fenetre-crans');
      verifier(bout.fondu[0] && !bout.fondu[1], `${ou} : au bout de la liste, le fondu est en haut (${JSON.stringify(bout)})`);
      verifier(Math.abs((await page.locator('.tete-roulette').boundingBox()).y - tete.y) < 1, `${ou} : le titre reste en place`);
      await photo(`${ou}-cultures-bout`);
    }
    for (const [quoi, geste] of [['le foyer', null], ['le plat du jour', 'plat']]) {
      await fermer();
      await lire(() => { const { session: s } = window.jeu; const f = s.partie.etat.meubles.find((x) => x.type === 'foyer'); s.recolte.derouler({ meubleId: f.id }, f, { x: innerWidth * 0.45, y: innerHeight * 0.45 }, false); });
      await attendre(450);
      if (geste) { await lire((g) => window.jeu.session.roulette.lancer(g), geste); await attendre(600); }
      await juger(ou, quoi, '.roulette', '.fenetre-crans', couche);
      await photo(`${ou}-${geste ?? 'foyer'}`);
    }
    // « Moi », avec quatorze choses à faire.
    await fermer();
    await lire(() => window.jeu.session.montrerFile(true));
    await page.locator('.carte-file').waitFor({ timeout: 6000 });
    await attendre(400);
    await lire(() => { const c = document.querySelector('.carte-file .corps-file'); const l = c.querySelector('.ligne-bulle'); for (let i = 0; i < 14; i++) c.append(l.cloneNode(true)); });
    await attendre(500);
    const moi = await juger(ou, '« Moi », longue file', '.carte-file', '.carte-file .corps-file', couche);
    verifier(moi.reste > 40, `${ou} : « Moi », la longue file défile (${moi.reste})`);
    await photo(`${ou}-moi`);
  }
  await o.contexte.close();
  console.log(`Les fenêtres qui défilent : entre les barres, fondu et petit trait (${vue}).`);
}

/** Le bouton de la vitesse : toucher change, tenir met en pause, toucher reprend comme avant ; au doigt et à la souris. */
async function vitesseTenue(vue) {
  if (vue === 'paysage') return;
  const ordi = vue === 'ordinateur';
  const o = await paysNeuf(vue, 'vitesse');
  const { page, lire, attendre, photo, contexte } = o;
  if (!ordi) { await page.setViewportSize({ width: 360, height: 780 }); await attendre(500); }
  const cdp = await contexte.newCDPSession(page);
  await lire(() => { window.menus = 0; addEventListener('contextmenu', (e) => { if (!e.defaultPrevented) window.menus++; }); window.jeu.session.recolte.attente = 1e9; });
  const v = () => lire(() => window.jeu.session.partie.etat.horloge.vitesse);
  const regler = (x) => lire((y) => window.jeu.session.partie.reglerVitesse(y), x);
  const dit = () => page.locator('.haut .vitesse').getAttribute('aria-label');
  const place = async () => { const b = await page.locator('.haut .vitesse').boundingBox(); return { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2), b }; };
  /** Un doigt (ou le bouton gauche) posé `ms`, glissé ou non avant d'être levé. */
  const appuyer = async (ms, vers = null) => {
    const p = await place();
    if (ordi) { await page.mouse.move(p.x, p.y); await page.mouse.down(); } else await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y }] });
    await page.waitForTimeout(vers ? 120 : ms);
    if (vers) {
      for (let k = 1; k <= 4; k++) { const q = { x: p.x + (vers.x * k) / 4, y: p.y + (vers.y * k) / 4 }; if (ordi) await page.mouse.move(q.x, q.y); else await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [q] }); }
      await page.waitForTimeout(ms);
    }
    const pendant = await v();
    if (ordi) await page.mouse.up(); else await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await attendre(420);
    return pendant;
  };
  await regler(1);
  for (const x of [2, 3, 5, 10, 1]) { await appuyer(60); verifier((await v()) === x, `${vue} : un toucher passe à ×${x} (${await v()})`); }
  for (const x of [1, 2, 5, 10]) {
    await regler(x); await attendre(120);
    verifier((await dit()) === `Vitesse ×${x}. Tenir pour mettre en pause`, `${vue} : ce que dit la voix (${await dit()})`);
    const pendant = await appuyer(800);
    verifier(pendant === 0 && (await v()) === 0, `${vue}, ×${x} : tenir met en pause, et lever ne change rien (${pendant}, ${await v()})`);
    verifier((await page.locator('.haut .vitesse').innerText()).trim() === 'Pause' && (await dit()) === `En pause. Toucher pour reprendre à ×${x}`, `${vue}, ×${x} : le bouton dit la pause (${await dit()})`);
    await appuyer(800);
    verifier((await v()) === 0, `${vue}, ×${x} : tenir encore reste en pause`);
    await appuyer(60);
    verifier((await v()) === x, `${vue} : toucher reprend à ×${x} (${await v()})`);
  }
  await photo('vitesse');
  // Sorti du bouton avant ou après : rien.
  await regler(3);
  for (const vers of [{ x: 0, y: 160 }, { x: -140, y: 90 }]) { await appuyer(700, vers); verifier((await v()) === 3, `${vue} : le doigt sorti du bouton ne fait rien (${await v()})`); }
  await appuyer(60);
  verifier((await v()) === 5, `${vue} : le toucher d’après compte (${await v()})`);
  // Une seule mémoire : Royaume ouvert et refermé, Espace, puis la page rechargée.
  await appuyer(800);
  await lire(() => window.jeu.session.quitterPage());
  await o.t.bouton('Royaume', '.outils'); await attendre(400);
  if (ordi) { await page.keyboard.press('Space'); await attendre(250); verifier((await v()) === 5, `Espace reprend à la même vitesse (${await v()})`); await page.keyboard.press('Space'); await attendre(250); await appuyer(60); verifier((await v()) === 5, `le bouton reprend ce qu’Espace a arrêté (${await v()})`); await appuyer(800); }
  await page.locator('.royaume .retour').first().click(); await attendre(400);
  await appuyer(60);
  verifier((await v()) === 5, `${vue} : Royaume n’oublie pas la vitesse (${await v()})`);
  await appuyer(800);
  await lire(() => window.jeu.session.quitterPage());
  await attendre(900);
  await page.reload();
  await entrer(page, 'Clairval');
  await page.waitForFunction(() => window.jeu?.moteur, null, { timeout: 90000 });
  await attendre(1200);
  verifier((await v()) === 0, `${vue} : rechargée en pause (${await v()})`);
  await appuyer(60);
  verifier((await v()) === 5, `${vue} : après un rechargement, le temps reprend à ×5 (${await v()})`);
  verifier(!(await lire(() => window.menus ?? 0)) && !(await lire(() => String(getSelection()))), `${vue} : ni menu du navigateur, ni texte choisi`);
  await contexte.close();
  console.log(`Le bouton de la vitesse : toucher, tenir, reprendre (${vue}).`);
}

/** Ce qui paraît sous le doigt qui l'ouvre (ou reparaît quand une fenêtre se ferme) ne reçoit pas le « clic » de ce même toucher, même tard, comme sur un téléphone lent ; le toucher d'après, lui, compte. */
async function doigtLeve(vue) {
  // À la souris, le navigateur envoie le « clic » là où le bouton a été enfoncé : la carte.
  if (vue === 'ordinateur') return;
  const v = await createServer({ logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
  const [M, c, A] = await Promise.all(['/src/modele/index.ts', '/src/carte/index.ts', '/src/jeu/banc/ateliers.ts'].map((x) => v.ssrLoadModule(x)));
  M.brancherCarte(c.generateur, c.climatPour);
  const metiers = A.paysDAteliers({ metiers: ['boulanger', 'fondeur', 'forgeron', 'tisserand', 'tanneur'] });
  const ateliers = JSON.stringify({ nom: 'Les ateliers', partie: M.serialiser({ ...metiers.e, horloge: { ...metiers.e.horloge, vitesse: 0 } }) });
  await v.close();
  const [ville, foyers] = [await preparerVillage(), await preparerFoyers()];
  const BOUTON = 'button:not(:disabled), input, textarea, .portrait-tete';
  const commencer = async (texte) => {
    const o = await paysNeuf(vue, 'doigtleve', undefined, texte);
    await o.lire((b) => {
      const { session: s } = window.jeu;
      s.partie.reglerVitesse(0);
      s.recolte.attente = 1e9;
      s.recolte.offre = s.recolte.visiteur = s.recolte.lettre = s.recolte.grave = null;
      s.changerOutil('agir');
      // La petite carte du coin est un dessin elle aussi : seule la grande compte.
      window.cartes = () => { const l = []; for (let y = 4; y < innerHeight; y += 6) for (let x = 4; x < innerWidth; x += 6) { const e = document.elementFromPoint(x, y); l.push({ x, y, carte: !!e?.matches('canvas.scene'), b: e?.closest(b) ?? null }); } return l; };
    }, BOUTON);
    return o;
  };
  /**
   * `avant` : remet l'écran comme avant ce toucher ; `chose` : ce que l'on touche (mètres), amené sous le doigt, sinon n'importe où ; `tenu` : l'appui long ;
   * `pendant` : ce qui arrive le doigt posé. Chaque bouton qui paraît là où il y avait la carte est éprouvé.
   */
  const eprouver = async (o, nom, { avant, chose, tenu = false, pendant, fenetre }) => {
    const mettre = async (q) => { await avant(); await o.attendre(300); if (chose) await o.lire(([a, b]) => { const { session: s } = window.jeu; s.camera.vue.echelle = 22; const x = s.camera.versEcran(a); s.camera.deplacer(b.x - x.x, b.y - x.y); s.version++; }, [chose, q]); await o.attendre(300); };
    const geste = (q, clic) => o.lire(async ([p, t, ouvrir, avecClic, b]) => {
      const dort = (ms) => new Promise((r) => setTimeout(r, ms));
      const carte = document.elementFromPoint(p.x, p.y);
      if (!carte?.matches('canvas.scene')) return { rate: 'la carte n’est pas sous le doigt' };
      const avant = window.cartes();
      const envoyer = (type, boutons) => carte.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: p.x, clientY: p.y, pointerId: 77, pointerType: 'touch', isPrimary: true, button: 0, buttons: boutons }));
      envoyer('pointerdown', 1);
      await dort(t ? 650 : 40);
      if (ouvrir) window.jeu.session.ouvrirRoyaume(ouvrir);
      if (ouvrir) await dort(300);
      envoyer('pointerup', 0);
      await dort(450);
      if (!avecClic) { const vus = new Map(); window.cartes().forEach((q, i) => { if (avant[i].carte && q.b) (vus.get(q.b) ?? vus.set(q.b, []).get(q.b)).push({ x: q.x, y: q.y }); }); return { points: [...vus.values()].map((l) => l[Math.floor(l.length / 2)]) }; }
      const e = document.elementFromPoint(p.x, p.y);
      const vise = e?.closest(b);
      if (!vise) return { rate: 'plus de bouton sous le doigt' };
      let recu = false;
      const noter = (x) => { recu = true; x.stopImmediatePropagation(); x.preventDefault(); };
      vise.addEventListener('click', noter, { capture: true });
      e.dispatchEvent(new PointerEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: p.x, clientY: p.y }));
      const premier = recu;
      // Un vrai toucher, ensuite, sur ce même bouton.
      e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: p.x, clientY: p.y, pointerId: 78, pointerType: 'touch', isPrimary: true }));
      e.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, clientX: p.x, clientY: p.y, pointerId: 78, pointerType: 'touch', isPrimary: true }));
      recu = false;
      e.dispatchEvent(new PointerEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: p.x, clientY: p.y }));
      vise.removeEventListener('click', noter, { capture: true });
      return { nom: (vise.getAttribute('aria-label') ?? vise.textContent ?? '').trim().slice(0, 40) || vise.className, premier, ensuite: recu };
    }, [q, tenu, pendant ?? null, clic, BOUTON]);
    const { width: l, height: h } = o.page.viewportSize();
    const milieu = await o.lire(([x, y]) => { const { camera: { zone: z } } = window.jeu.session; const p = { x: Math.round((z.x0 + z.x1) / 2), y: Math.round((z.y0 + z.y1) / 2) }; return p.x > 0 && p.x < x && p.y > 0 && p.y < y ? p : { x: x / 2, y: y / 2 }; }, [l, h]);
    await mettre(milieu);
    const { points, rate } = await geste(milieu, false);
    verifier(points, `${nom} : ${rate}`);
    if (fenetre) verifier(await o.page.locator(fenetre).first().isVisible(), `${nom} : ça s’ouvre`);
    const [vus, rates] = [[], []];
    for (const q of points.slice(0, 8)) {
      await mettre(q);
      const r = await geste(q, true);
      if (r.rate) { rates.push(`${r.rate} ${JSON.stringify(q)}`); continue; }
      vus.push(r.nom);
      verifier(!r.premier, `${nom} : le doigt levé ne touche pas « ${r.nom} »`);
      verifier(r.ensuite, `${nom} : le toucher d’après, lui, touche « ${r.nom} »`);
    }
    verifier(vus.length, `${nom} : un bouton paraît sous le doigt, sans quoi cette épreuve ne prouve rien (${rates.join(' ; ')})`);
    console.log(`  ${vue}, ${nom} : ${vus.length} boutons sous le doigt, aucun touché (${vus.join(' · ')})`);
  };
  const net = (o, plus) => async () => { await o.lire(() => { const { session: s } = window.jeu; document.querySelectorAll('.royaume .retour').forEach((b) => b.offsetParent && b.click()); s.roulette.fermer(); s.familles.fermer(); s.maFamille.fermer(); s.montrerFile(false); s.ouvrir(null); s.changerOutil('agir'); }); await plus?.(); };

  let o = await commencer(ville.texte);
  const terre = await o.lire(() => { const { session: s } = window.jeu; for (const f of s.partie.etat.simulation.familles.familles) for (let r = 0; r < 30; r += 1.5) for (let a = 0; a < 6.3; a += 0.5) { const q = { x: (f.x ?? f.maison.x) + Math.cos(a) * r, y: (f.y ?? f.maison.y) + Math.sin(a) * r }; if (s.familles.sous(q) && !s.familles.passantSous(q)) return q; } return null; });
  verifier(terre, 'la terre d’une famille se touche');
  await eprouver(o, 'la fiche d’une famille', { avant: net(o), chose: terre, fenetre: '.carte-famille' });
  // Ce qui reparaît dessous n'est pas au même endroit debout et couché.
  const ferme = vue === 'portrait' ? 'construire' : 'carte';
  // De l'herbe nue : une chose bâtie ouvrirait son petit menu.
  const herbe = await o.lire(() => { const { x, y } = window.jeu.session.promeneur.ou(); return { x: x - 7, y: y - 7 }; });
  await eprouver(o, `« ${ferme} » qui se referme`, { chose: herbe, avant: net(o, () => o.lire((x) => { if (x === 'carte') window.jeu.session.ouvrir('carte'); else document.querySelector('.outils button[data-commande="construire"]').click(); }, ferme)) });
  // En dernier : quitter une page de Royaume passe par le retour du téléphone, qui arrive un peu plus tard.
  await eprouver(o, 'une page qui s’ouvre le doigt posé', { avant: net(o), tenu: true, pendant: 'Commerce', fenetre: '.royaume' });
  await o.contexte.close();

  o = await commencer(foyers.seul);
  const alix = await o.lire(() => { const { session: s } = window.jeu; const g = s.partie.etat.simulation.personnes.find((x) => x.id === 'journalier-900'); s.maFamille.sous = (q) => (Math.hypot(g.x - q.x, g.y - q.y) < 2 ? g.id : null); return { x: g.x, y: g.y }; });
  await eprouver(o, 'une rencontre', { avant: net(o), chose: alix, fenetre: '.carte-rencontre' });
  await o.contexte.close();

  o = await commencer(ateliers);
  await o.lire((id) => { const { session: s } = window.jeu; if (!s.toits.has(id)) s.basculerToitDe(id); }, metiers.maison);
  for (const tenu of [false, true]) await eprouver(o, `la fenêtre d’un atelier, ${tenu ? 'doigt tenu' : 'au toucher'}`, { avant: net(o), chose: metiers.ou.enclume, tenu, fenetre: '.atelier' });
  // Ce qu'il fait : dehors, là où rien ne le cache.
  const lui = await o.lire(() => window.jeu.session.promeneur.ou());
  await eprouver(o, '« Moi », doigt tenu', { avant: net(o), chose: lui, tenu: true, fenetre: '.carte-file' });
  await o.contexte.close();
}

/** Les deux petites cartes, famille et rencontre, dans tous leurs cas : rien ne déborde ni ne se coupe, 44 pixels sous le doigt, à quatre tailles, de jour et de nuit. */
async function cartesGens() {
  const [ville, foyers, dette, arrivee] = [await preparerVillage(), await preparerFoyers(), await preparerPrets(), await preparerDomaine()];
  const TAILLES = [['320', { width: 320, height: 568 }], ['360', { width: 360, height: 780 }], ['couche', { width: 780, height: 360 }], ['ordi', { width: 1366, height: 768 }]];
  let o;
  /** Là où il ne reste que le portrait à toucher. */
  const serrees = [];
  const tenir = async (nom, quoi = '.carte-famille') => {
    await o.page.waitForSelector(`${quoi}:visible`, { timeout: 8000 });
    // C'est l'essai qui choisit le jour ou la nuit, pas l'heure du jeu ; et les couleurs changent d'un coup.
    await o.lire(() => { const { documentElement: r } = document; r.style.transition = 'none'; if (!Object.hasOwn(r, 'dataset')) Object.defineProperty(r, 'dataset', { value: { ...r.dataset } }); });
    for (const [taille, vue] of TAILLES) {
      await o.page.setViewportSize(vue);
      await o.attendre(250);
      const fautes = await o.lire((q) => {
        const c = document.querySelector(q);
        const r = c.getBoundingClientRect();
        const l = [];
        if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) l.push(`la carte dépasse : ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`);
        if (Math.abs(r.width - 264) > 1) l.push(`large de ${r.width}`);
        for (const e of c.querySelectorAll('*')) {
          const b = e.getBoundingClientRect();
          // La rangée des bijoux glisse : ce qui en dépasse est caché, et c'est voulu.
          if (b.width && !e.closest('.bijoux-gens > *') && (b.right > r.right + 0.5 || b.left < r.left - 0.5)) l.push(`${e.className || e.tagName} « ${e.textContent.slice(0, 30)} » sort de la carte`);
          const p = e.parentElement.closest('button, .cases-gens > div, .encadre-gens');
          if (p && c.contains(p) && !(e instanceof SVGElement) && b.width) { const z = p.getBoundingClientRect(); if (b.right > z.right + 0.5 || b.left < z.left - 0.5 || b.bottom > z.bottom + 0.5) l.push(`« ${e.textContent} » sort de sa case`); }
          if (e.tagName === 'BUTTON' && !e.matches('.fermer-voix') && b.width && (b.width < 43.5 || b.height < 43.5)) l.push(`bouton « ${e.textContent || e.getAttribute('aria-label')} » de ${Math.round(b.width)} × ${Math.round(b.height)}`);
          if (e.tagName === 'BUTTON' && !e.getAttribute('aria-label')) l.push(`bouton « ${e.textContent} » sans nom pour la voix`);
        }
        const corps = c.querySelector('.corps-gens');
        // Au téléphone couché, une carte haute glisse ; ailleurs, sans le « i », tout se lit d'un coup.
        if (corps.scrollHeight > corps.clientHeight + 1 && innerHeight > 700 && !c.querySelector('.plis-gens')) l.push('il faut faire glisser pour tout lire');
        return l;
      }, quoi);
      if (!(await placeACote(o))) {
        // Un très petit écran plein de messages : il reste le portrait, qui ferme aussi.
        const tete = await o.page.locator(`${quoi} .portrait-tete`).boundingBox();
        if (taille !== '320' || tete.width < 43.5 || tete.height < 43.5) fautes.push('nulle part où toucher pour la fermer');
        serrees.push(`${nom} (${taille})`);
      }
      if (await o.page.locator(`${quoi} .icone path[d="M6 6l12 12M18 6L6 18"]`).count()) fautes.push('une croix');
      for (const moment of ['jour', 'nuit']) {
        await o.lire((m) => document.documentElement.setAttribute('data-moment', m), moment);
        await o.page.waitForTimeout(80);
        await o.page.screenshot({ path: join(sortie, `cartes-${nom}-${taille}-${moment}.png`) });
      }
      await o.lire(() => document.documentElement.setAttribute('data-moment', 'jour'));
      verifier(!fautes.length, `carte « ${nom} », ${taille} : ${fautes.join(' ; ')}`);
    }
  };
  const texte = async (q = '.carte-famille') => (await o.page.locator(q).innerText()).replace(/\s+/g, ' ');
  const toucher = async (cle) => { await o.lire((c) => document.querySelector(`.carte-gens:not([hidden]) [data-cle="${c}"]`).click(), cle); await o.attendre(700); };
  const ouvrir = (id, de = null) => o.lire(([x, d]) => { const { session: s } = window.jeu; s.changerOutil('agir'); s.familles.fermer(); s.familles.ouvrir(x ?? s.partie.etat.simulation.familles.familles.find((f) => !d || f[d]).id); }, [id, de]);
  const pause = () => o.lire(() => window.jeu.session.partie.reglerVitesse(0));
  /** Change la famille ouverte : l'essai porte sur l'écran. */
  const regler = (compte, f = {}) => o.lire(([c, x]) => { const { partie } = window.jeu.session; const e = partie.etat; const s = e.simulation.familles; const { pas } = e.simulation; const plus = c.part ? { ...c, part: { ...c.part, pas: pas + c.part.pas } } : c; partie.vivre({ ...e, simulation: { ...e.simulation, familles: { ...s, familles: s.familles.map((y, i) => (i ? y : { ...y, ...x, compte: { ...y.compte, demande: undefined, part: undefined, ...plus } })) } } }); }, [compte, f]);

  o = await paysNeuf('portrait', 'cartes', undefined, ville.texte);
  await pause();
  await regler({ bonheur: 86, toit: 0, faim: 0 });
  await ouvrir();
  await o.attendre(900);
  await tenir('famille');
  // Pas de croix. On ferme en touchant à côté, même chez eux ; au clic ; avec Échap ; avec le retour du téléphone ; et la voix a son bouton.
  await o.page.setViewportSize(TAILLES[1][1]);
  const maison = (await o.lire(() => window.jeu.session.partie.etat.simulation.familles.familles[0].terre.parcelle));
  const fermee = async (comment) => { await o.attendre(600); verifier(!(await o.page.locator('.carte-gens:visible').count()), `la carte se ferme : ${comment}`); await ouvrir(); await o.page.waitForSelector('.carte-famille:visible', { timeout: 8000 }); await o.attendre(300); };
  await o.autour({ x: maison.x + maison.l / 2, y: maison.y + maison.h / 2 + 4 }, 7);
  await fermerCarte(o, 'eux');
  await fermee('toucher chez eux');
  const clic = await placeACote(o, 'personne');
  await o.page.mouse.click(clic.x, clic.y);
  await fermee('un clic à côté');
  await o.page.keyboard.press('Escape');
  await fermee('Échap');
  await o.page.goBack();
  await fermee('le retour du téléphone');
  verifier((await o.page.locator('.carte-famille .fermer-voix').getAttribute('aria-label')) === 'Fermer', 'la voix a un bouton Fermer');
  await o.lire(() => document.querySelector('.carte-famille .fermer-voix').click());
  await fermee('le bouton de la voix');
  // Leur maison a sa pancarte : toucher leur nom ouvre les deux champs, le retoucher les referme.
  const ecrire = o.page.locator('.carte-famille .noms-famille');
  await o.page.locator('.carte-famille .titre-lieu').tap();
  await o.attendre(500);
  verifier((await o.page.locator('.carte-famille').isVisible()) && (await ecrire.isVisible()), 'toucher le nom ouvre les champs, et ne ferme pas');
  await o.page.locator('.carte-famille .titre-lieu').tap();
  await o.attendre(500);
  verifier((await o.page.locator('.carte-famille').isVisible()) && !(await ecrire.isVisible()), 'le retoucher les referme');
  // Elle paraît sous le doigt qui l'appelle : le « clic » de ce même toucher tombe sur elle, et ne doit ni la fermer ni rien changer.
  for (const ou of ['.portrait-tete', '[data-cle="nom"]', '[data-cle="nommer"]']) {
    const tenue = await o.lire((q) => { const e = document.querySelector(`.carte-famille ${q}`); if (!e) return null; e.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })); const { familles: f } = window.jeu.session; return !!f.carte && !f.noms; }, ou);
    verifier(tenue, `le doigt qui ouvre la carte ne touche pas aussi ce qui paraît dessous (${ou})`);
  }
  await o.page.locator('.carte-famille .portrait-tete').tap();
  await fermee('le portrait');
  await regler({ bonheur: 45, toit: 0, faim: 3, dette: undefined }, { nom: 'Charpentier' });
  await tenir('nom-long');
  await regler({ bonheur: 22, toit: 40, faim: 2, grenier: 3, cote: 0, demande: { pas: 0, ouverte: true } });
  await tenir('ils-ont-faim');
  await regler({ bonheur: 12, toit: 40, faim: 0, part: { pas: 5 * 1440, cause: 'impots' } });
  await tenir('ils-partent');
  await regler({ bonheur: 86, toit: 0 });
  await toucher('infos');
  for (const pli of ['famille', 'bonheur', 'argent', 'gouts']) { await toucher(`pli/${pli}`); await tenir(`i-${pli}`); }
  // « Ou un bijou » : tous les bijoux du jeu, la rangée glisse dans la carte ; un marqué, son effet, puis « Oui ».
  const parer = (liste) => o.lire((l) => { const { partie } = window.jeu.session; const e = partie.etat; const [s] = e.simulation.stocks.filter((x) => x.genre !== 'foyer'); partie.vivre({ ...e, simulation: { ...e.simulation, stocks: e.simulation.stocks.map((x) => (x === s ? { ...x, contenu: { ...x.contenu, ...Object.fromEntries(l.map((r) => [r, 1])) } } : x)) } }); }, liste);
  const BIJOUX = ['bijoux_anneau_cuivre', 'bijoux_bracelet_cuivre', 'bijoux_argent', 'bijoux_bracelet_argent', 'bijoux_anneau_or', 'bijoux', 'bijoux_emeraude', 'bijoux_diamant', 'bijoux_couronne'];
  await parer(BIJOUX);
  await toucher('pli/gouts');
  await o.attendre(700);
  verifier(/Ou un bijou/.test(await texte()), `la rangée des bijoux (${await texte()})`);
  verifier(await o.lire(() => { const r = document.querySelector('.carte-famille .bijoux-gens'); r.scrollLeft = 40; return r.scrollWidth > r.clientWidth && r.scrollLeft === 40; }), 'la rangée glisse');
  await toucher('bijou/bijoux_argent');
  verifier(await o.lire(() => document.querySelector('.carte-famille .bijoux-gens').scrollLeft === 40), 'elle garde sa place quand on touche');
  await tenir('bijou');
  await toucher('bijou/bijoux_couronne');
  await toucher('offrir');
  verifier(/Offrir une couronne à l’émeraude \? Elle vaut 960 pièces/.test(await texte()), `« Oui » d’abord (${await texte()})`);
  await tenir('bijou-oui');
  await toucher('question/non');
  // Téléphone couché, la question se pose sous la longue liste : elle se voit sans chercher.
  await o.page.setViewportSize(TAILLES[2][1]);
  await o.attendre(300);
  await toucher('renvoyer');
  verifier(await o.lire(() => { const [q, c] = ['.encadre-gens', '.corps-gens'].map((x) => document.querySelector(`.carte-famille ${x}`).getBoundingClientRect()); return q.top >= c.top - 1 && q.bottom <= c.bottom + 1; }), 'la question se voit aussitôt');
  await tenir('renvoyer');
  await o.contexte.close();

  o = await paysNeuf('portrait', 'cartes', undefined, dette.faim);
  await pause();
  await ouvrir(dette.affames);
  await o.attendre(900);
  verifier(/Prêter/.test(await texte()), `un prêt (${await texte()})`);
  await tenir('un-pret');
  await o.contexte.close();

  o = await paysNeuf('portrait', 'cartes', undefined, dette.fonder);
  await pause();
  await ouvrir(null, 'fondateur');
  await o.attendre(900);
  await tenir('travaille-pour-toi');
  await o.contexte.close();

  o = await paysNeuf('portrait', 'cartes', undefined, arrivee.texte);
  await pause();
  await ouvrir();
  await o.attendre(900);
  await tenir('ils-arrivent');
  await toucher('refuser');
  await tenir('refuser');
  // Celle qui bâtit : la même famille, sur une terre donnée d'office.
  await o.lire(() => { const { session: s } = window.jeu; const vraie = s.familles.lire.bind(s.familles); s.familles.renoncer(); s.familles.lire = (x) => { const v = vraie(x); return v && { ...v, etape: 'bati', terre: 'Terre louée, 156 m²', chantier: { numero: 9, nom: 'Fenêtres, faîtage et rives', part: 0.62, jours: 12 }, phrase: 'Ils bâtissent leur maison : elle sera finie dans 12 jours environ.' }; }; });
  await o.attendre(700);
  await tenir('ils-batissent');
  await o.lire(() => { const { session: s } = window.jeu; const vraie = s.familles.lire.bind(s.familles); s.familles.lire = (x) => { const v = vraie(x); return v && { ...v, chantier: undefined, phrase: 'Leur maison est finie. Ils tracent leur potager.' }; }; });
  await o.attendre(700);
  await tenir('maison-finie');
  // Une maison laissée, à racheter ; puis sans assez de pièces.
  const laisser = (plus) => o.lire((q) => { const { session: s } = window.jeu; s.familles.lireLaissee = () => ({ id: 'laissee-1', de: 'Charpentier', prix: 1140, jours: 6, etat: 0.72, phrase: 'Elle t’est proposée encore 6 jours. Ensuite, une autre famille pourra la prendre.', ou: { x: 1, y: 1 }, possible: true, ...q }); s.familles.carte = { id: 'laissee-1', details: false }; }, plus);
  await laisser({});
  await o.attendre(700);
  await tenir('maison-laissee');
  await toucher('racheter');
  await tenir('racheter');
  await o.lire(() => window.jeu.session.familles.renoncer());
  await laisser({ possible: false, prix: 9140, etat: 0.3, jours: 0 });
  await o.attendre(700);
  await tenir('pas-assez');
  await o.contexte.close();

  // Une rencontre : le vrai pays d'abord, puis toutes les raisons de la simulation.
  o = await paysNeuf('portrait', 'cartes', undefined, foyers.seul);
  await pause();
  const rencontre = (barre, plus = null) => o.lire(([b, p]) => {
    const { session: s } = window.jeu;
    const e = s.partie.etat;
    s.partie.vivre({ ...e, simulation: { ...e.simulation, lignee: { ...e.simulation.lignee, cours: { 'journalier-900': { barre: b, maj: e.simulation.pas } } } } });
    window.vraiPromis ??= s.maFamille.lire.bind(s.maFamille);
    s.maFamille.lire = () => { const v = window.vraiPromis(); return v && p ? { ...v, ...p } : v; };
    s.changerOutil('agir');
    s.maFamille.ouvrir('journalier-900');
  }, [barre, plus]);
  await rencontre(48);
  await o.attendre(900);
  verifier(/Se promener \+8 .*Demander Dès 55 Offrir : \S.*$/.test(await texte('.carte-rencontre')), `une rencontre (${await texte('.carte-rencontre')})`);
  await tenir('rencontre', '.carte-rencontre');
  // Une case pâle ouverte, avec le cadeau : les deux lignes tiennent.
  await toucher('demander');
  await tenir('rencontre-pourquoi', '.carte-rencontre');
  await toucher('demander');
  await o.lire(() => { const { partie } = window.jeu.session; const e = partie.etat; const [s] = e.simulation.stocks.filter((x) => x.genre !== 'foyer'); partie.vivre({ ...e, simulation: { ...e.simulation, stocks: e.simulation.stocks.map((x) => (x === s ? { ...x, contenu: { ...x.contenu, bijoux_argent: 1, bijoux: 1, bijoux_emeraude: 1, bijoux_diamant: 1, bijoux_couronne: 1 } } : x)) } }); });
  await o.attendre(700);
  await toucher('bijou/bijoux_argent');
  await tenir('rencontre-bijou', '.carte-rencontre');
  // Sans bijou, la suite se lit comme avant.
  await o.lire(() => { const { partie } = window.jeu.session; const e = partie.etat; partie.vivre({ ...e, simulation: { ...e.simulation, stocks: e.simulation.stocks.map((x) => ({ ...x, contenu: Object.fromEntries(Object.entries(x.contenu).filter(([r]) => !r.startsWith('bijoux'))) })) } }); });
  await rencontre(74);
  await o.attendre(700);
  await tenir('rencontre-sure', '.carte-rencontre');
  await toucher('demander');
  await tenir('demander', '.carte-rencontre');
  await rencontre(60);
  await o.attendre(700);
  await toucher('demander');
  await tenir('demander-risque', '.carte-rencontre');
  const raisons = [
    ['Vous êtes déjà en promenade.', 'Il te faut 4 graines et plants, ou de quoi remplir un panier.', 'Il te faut une maison couverte, avec une porte.'],
    ['Quelqu’un dort encore.', 'Ton dernier cadeau est tout frais : attends 2 jours.', 'Tu as déjà promis ta main.'],
    ['Vous vous êtes déjà promenés aujourd’hui.', 'Ton dernier cadeau est tout frais : attends 1 jour.', 'Laisse-la réfléchir : encore 12 jours.'],
    ['Approche-toi d’abord d’elle.', 'Il te faut 3 planches, ou de quoi remplir un panier.', 'Il vous faut un lit pour deux, ou un lit de plus.'],
    ['On se promène de jour.', 'Il te faut 3 planches, ou de quoi remplir un panier.', 'Les Charpentier ne t’estiment pas assez : l’estime du village doit être à 40.'],
    ['Il faut être tous les deux dehors.', 'Il te faut 3 planches, ou de quoi remplir un panier.', 'C’est déjà oui.'],
    ['Attends que l’ouvrage en cours soit fini.', 'Il te faut 3 planches, ou de quoi remplir un panier.', 'Vous ne vous connaissez pas encore assez.'],
  ];
  for (const [i, [a, b, c]] of raisons.entries()) {
    await rencontre(74, { nom: 'Marguerite Charpentier', qui: 'Fille des Charpentier', aime: 'le bois sculpté', metier: 'charpentière', promener: { possible: false, raison: a }, offrir: { possible: false, dit: b }, demander: { possible: false, raison: c, risque: false } });
    await o.attendre(700);
    verifier(!/Pas maintenant/.test(await texte('.carte-rencontre')), `chaque raison a son mot court (${await texte('.carte-rencontre')})`);
    await toucher(['promener', 'offrir', 'demander'][i % 3]);
    verifier((await texte('.carte-rencontre')).endsWith([a, b, c][i % 3]), `la raison entière se lit dessous (${await texte('.carte-rencontre')})`);
    await tenir(`raisons-${i + 1}`, '.carte-rencontre');
  }
  await o.contexte.close();
  if (serrees.length) console.log(`Seul le portrait reste à toucher : ${serrees.join(', ')}.`);
  console.log('Les petites cartes d’une famille et d’une rencontre, tous leurs cas, quatre tailles, jour et nuit.');
}

/** Les collets : leur repère par-dessus les arbres, de jour, de nuit, sous la neige et de loin ; le rond en Regarder ; le menu et ses mots. */
async function collets(vue) {
  const o = await paysNeuf(vue, 'collets');
  const { page, t, m, lire, photo, autour } = o;
  await lire(() => window.jeu.session.partie.reglerVitesse(0));
  /** Pose l'état voulu : l'essai regarde l'écran, pas les règles. */
  const poser = (quoi, arg) => lire(([code, a]) => { const { partie } = window.jeu.session; partie.h = { ...partie.h, present: new Function('e', 'a', `return (${code})(e, a);`)(partie.etat, a) }; window.jeu.session.version++; }, [quoi.toString(), arg]);
  // Un arbre au large feuillage, puis un pré dégagé tout près.
  const lieux = await lire(() => {
    const { session: s } = window.jeu;
    const d = s.promeneur.ou();
    // D'assez près : de loin, un arbre ne se touche pas.
    s.camera.recadrer({ x0: d.x - 8, y0: d.y - 8, x1: d.x + 8, y1: d.y + 8 }, { marge: 0, anime: false });
    const arbre = (p, r) => { const n = s.natureEn(p, r); return n?.genre === 'sauvage' ? n.sauvageId : null; };
    let sous = null;
    let pre = null;
    for (let r = 8; r < 45 && !(sous && pre); r += 1.5) for (let k = 0; k < 48; k++) {
      const p = { x: d.x + Math.cos((k * Math.PI) / 24) * r, y: d.y + Math.sin((k * Math.PI) / 24) * r };
      const autour = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      const id = arbre(p, 0);
      if (!sous && id && autour.every(([x, y]) => arbre({ x: p.x + x * 1.2, y: p.y + y * 1.2 }, 0) === id)) sous = p;
      if (!pre && !id && autour.every(([x, y]) => [2, 4].every((e) => !arbre({ x: p.x + x * e, y: p.y + y * e }, 0)))) pre = p;
    }
    return { sous, pre };
  });
  verifier(lieux.sous && lieux.pre, `un arbre et un pré (${JSON.stringify(lieux)})`);
  const { sous, pre } = lieux;
  /** Les trois états côte à côte à cet endroit : tendu, pris, à remettre. */
  const trois = (q) => poser((e, p) => ({ ...e, simulation: { ...e.simulation, peche: { ...e.simulation.peche, collets: [{ id: 'collet-1', x: p.x, y: p.y, depuis: 0, usure: 0 }, { id: 'collet-2', x: p.x + 3, y: p.y + 1, depuis: 0, usure: 0, prise: { espece: 'lapin', pas: e.simulation.pas } }, { id: 'collet-3', x: p.x - 3, y: p.y + 1, depuis: 0, usure: 0, detendu: true }] } } }), q);
  const heure = (jour, h) => poser((e, [j, k]) => ({ ...e, horloge: { ...e.horloge, jour: j, heure: k }, simulation: { ...e.simulation, pas: j * 1440 + k * 60 } }), [jour, h]);
  /** Le ruban ou le piquet est-il peint là, sur le calque ? */
  const peint = (p) => lire((q) => { const { camera: c } = window.jeu.session; const e = c.versEcran({ x: q.x, y: q.y - 0.3 }); const g = document.querySelector('canvas.calque'); const k = g.width / c.largeur; const d = g.getContext('2d').getImageData(Math.round((e.x - 24) * k), Math.round((e.y - 40) * k), Math.round(48 * k), Math.round(40 * k)).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 200) n++; return n / (k * k); }, p);
  const tete = async (p) => { const q = await m(p.x, p.y - 0.3); return { x: q.x, y: q.y - 20 }; };
  const ronds = () => lire(() => window.jeu.session.affichage().marques.filter((x) => x.style === 'fantome').length);
  const jour = await lire(() => window.jeu.session.partie.etat.horloge.jour);
  const montrer = async (p, d, nom) => {
    await autour(p, d);
    await o.attendre(900);
    for (const [quoi, dx, dy] of [['tendu', 0, 0], ['pris', 3, 1], ['à remettre', -3, 1]]) verifier((await peint({ x: p.x + dx, y: p.y + dy })) > 60, `${nom} : le repère « ${quoi} » se voit`);
    await photo(nom);
  };

  await heure(jour, 13);
  for (const outil of ['Regarder', 'Agir']) {
    await t.bouton(outil, '.outils');
    // Le panneau de l'arrivée se referme : il cacherait les collets.
    const croix = page.locator('.invite.debuts > button').first();
    if (await croix.isVisible()) await croix.click();
    for (const [ou, p] of [['pre', pre], ['sous-un-arbre', sous]]) {
      await trois(p);
      await montrer(p, 6, `${ou}-${outil.toLowerCase()}`);
      verifier((await ronds()) === (outil === 'Regarder' ? 3 : 0), `les ronds en ${outil} (${await ronds()})`);
    }
  }
  // Touché depuis Construire : on passe en Agir, et son menu s'ouvre du premier coup.
  await trois(pre);
  await autour(pre, 6);
  await t.main.section('champs');
  await lire(() => window.jeu.session.ouvrir(null));
  await o.attendre(300);
  await t.poser(await tete(pre));
  await o.attendre(300);
  verifier(await lire(() => { const { session: s } = window.jeu; return s.outil === 'agir' && s.roulette.ouverte && s.roulette.titre === 'Collet'; }), 'touché depuis Construire, le collet ouvre son menu en Agir');
  await photo('depuis-construire');
  await lire(() => { const { session: s } = window.jeu; s.roulette.fermer(); s.changerOutil('regarder'); });
  await trois(sous);
  await t.bouton('Regarder', '.outils');
  await montrer(sous, 25, 'plus-loin');
  await montrer(sous, 60, 'de-loin');
  await heure(jour, 23.5);
  await montrer(sous, 6, 'nuit');
  await heure(43, 13);
  await montrer(sous, 6, 'neige');
  await heure(43, 23.5);
  await montrer(sous, 6, 'neige-la-nuit');
  await heure(jour, 13);

  // Toucher un repère, sous l'arbre comme au pré : le menu du collet, avec les bons mots.
  for (const [dx, dy, mot, nom] of [[0, 0, 'Enlever le collet', 'menu-enlever'], [3, 1, 'Relever le collet', 'menu-relever'], [-3, 1, 'Remettre le collet', 'menu-remettre']]) for (const outil of ['Regarder', 'Agir']) {
    await t.bouton(outil, '.outils');
    await trois(sous);
    const p = { x: sous.x + dx, y: sous.y + dy };
    await autour(p, 6);
    await o.attendre(400);
    await t.toucher(await tete(p));
    await page.waitForSelector('.roulette:visible', { timeout: 5000 });
    const dit = await t.crans();
    verifier(dit.startsWith('Collet') && dit.includes(mot) && !/Reprendre|Retendre/.test(dit), `« ${mot} » en ${outil} (${dit})`);
    if (outil === 'Regarder') await photo(nom);
    await t.aCote();
    verifier((await lire(() => window.jeu.session.outil)) === outil.toLowerCase(), `on reste en ${outil}`);
  }
  // Remettre, puis relever, joués jusqu'au bout : le collet reste en place, de nouveau tendu ; la prise, elle, est rapportée.
  for (const [mot, plus, nom] of [['Remettre le collet', { detendu: true }, 'remis'], ['Relever le collet', { prise: 'lapin' }, 'releve']]) {
    await t.bouton('Regarder', '.outils');
    await poser((e, [p, x]) => ({ ...e, simulation: { ...e.simulation, peche: { ...e.simulation.peche, collets: [{ id: 'collet-1', x: p.x, y: p.y, depuis: e.simulation.pas, usure: 0, ...(x.detendu && { detendu: true }), ...(x.prise && { prise: { espece: x.prise, pas: e.simulation.pas } }) }] } } }), [pre, plus]);
    await autour(pre, 6);
    await o.attendre(400);
    const viande = async () => (await t.etat()).simulation.bilan.recolte.viande ?? 0;
    const [avant, reserve] = [await viande(), (await t.etat()).simulation.peche.prets];
    await t.toucher(await tete(pre));
    await t.cran(mot);
    await lire(() => window.jeu.session.partie.reglerVitesse(1));
    verifier(await o.passer(12, () => { const [c] = window.jeu.session.partie.etat.simulation.peche.collets; return !!c && !c.detendu && !c.prise; }), `${mot} : il est de nouveau tendu`);
    await lire(() => window.jeu.session.partie.reglerVitesse(0));
    await o.attendre(500);
    const s = (await t.etat()).simulation;
    verifier(s.peche.collets.length === 1 && s.peche.collets[0].id === 'collet-1' && s.peche.prets === reserve, `${mot} : il reste en place`);
    verifier((await viande()) > avant === !!plus.prise, `${mot} : la viande (${avant}, puis ${await viande()})`);
    await photo(nom);
  }
  // On l'enlève pour de bon, sans quitter Regarder : il n'y a plus ni piège, ni repère.
  await t.bouton('Regarder', '.outils');
  await poser((e, p) => ({ ...e, simulation: { ...e.simulation, peche: { ...e.simulation.peche, collets: [{ id: 'collet-1', x: p.x, y: p.y, depuis: e.simulation.pas, usure: 0 }] } } }), pre);
  await autour(pre, 6);
  await o.attendre(400);
  const prets = (await t.etat()).simulation.peche.prets;
  await t.toucher(await tete(pre));
  await t.cran('Enlever le collet');
  await lire(() => window.jeu.session.partie.reglerVitesse(1));
  verifier(await o.passer(12, () => !window.jeu.session.partie.etat.simulation.peche.collets.length), 'le collet est enlevé');
  await lire(() => window.jeu.session.partie.reglerVitesse(0));
  await o.attendre(500);
  verifier((await t.etat()).simulation.peche.prets === prets + 1, 'il est récupéré');
  await photo('enleve');
  await o.contexte.close();
  console.log(`Les collets : repères au pré, sous un arbre, de loin, la nuit, sous la neige ; les ronds ; Enlever, Relever, Remettre (${vue}).`);
}

let production = null;
/** Les ateliers du chapitre 6, bâtis, au niveau 30 (`src/jeu/banc/productions.ts`). */
async function preparerProductions() {
  if (production) return production;
  const v = await createServer({ logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
  const [M, c, P] = await Promise.all(['/src/modele/index.ts', '/src/carte/index.ts', '/src/jeu/banc/productions.ts'].map((x) => v.ssrLoadModule(x)));
  M.brancherCarte(c.generateur, c.climatPour);
  const { e, ...reste } = P.productions();
  await v.close();
  return (production = { ...reste, texte: JSON.stringify({ nom: 'Les productions', partie: M.serialiser(e) }) });
}
/** Les productions du chapitre 6 : chacune à sa place dans le tiroir de Construire, avec son prix ; la vigne, tracée, effacée, refaite, bâtie ; et la fiche de chaque atelier. */
async function productions(vue) {
  const p = await preparerProductions();
  const o = await paysNeuf(vue, 'productions', undefined, p.texte);
  const { t, lire, photo, attendre } = o;
  await lire(() => window.jeu.session.partie.reglerVitesse(0));
  // Le tiroir : la section, la case, la ligne, et son prix dessous.
  const lus = {};
  for (const [section, laCase, nom, ressource] of [
    ['champs', 'Serre', 'Petite serre', /Verre/], ['champs', 'Serre', 'Grande serre', /Verre/], ['ateliers', 'Fours', 'Four de verrier', /Briques/], ['ateliers', 'Pressoir', 'Pressoir', /Planches/], ['etablis', 'Table de couture', 'Table de couture', /Planches/],
    ['etablis', 'Pupitre de copiste', 'Pupitre de copiste', /Planches/], ['etablis', 'Établi d’orfèvre', 'Établi d’orfèvre', /Planches/], ['decorer', 'Tapis', 'Tapis noué', /Tapis/], ['ranger', 'Armoire', 'Bibliothèque', /Planches/],
    ['maison', 'Fenêtre', 'Fenêtre à croisillons', /Verre/], ['maison', 'Fenêtre', 'Fenêtre de toile cirée', /Cire/], ['champs', 'Vigne', 'Rang de vigne', /[Pp]lants/],
  ]) {
    await t.main.laCase(section, laCase);
    await t.main.clic('.ligne-k', nom);
    const vu = await lire(() => { const q = document.querySelector('.pied-k'); const r = q.getBoundingClientRect(); return { titre: q.querySelector('.titre-k').innerText.replace(/\s+/g, ' '), prix: [...q.querySelectorAll('.prix-k [aria-label]')].map((x) => x.getAttribute('aria-label')).join(' ; '), dedans: r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight + 1 }; });
    lus[nom] = vu.titre;
    verifier(vu.titre.startsWith(nom) && ressource.test(vu.prix) && vu.dedans, `${nom} et son prix (${JSON.stringify(vu)})`);
    if (['Four de verrier', 'Table de couture', 'Fenêtre à croisillons', 'Rang de vigne'].includes(nom)) await photo(`tiroir-${nom.toLowerCase().normalize('NFD').replace(/[^a-z]+/g, '-')}`);
    await t.main.clic('.retour-k');
  }
  verifier(/Vitrée/.test(lus['Fenêtre à croisillons']) && /Sans vitre/.test(lus['Fenêtre de toile cirée']) && /un mètre/.test(lus['Rang de vigne']), `vitrée, sans vitre, au mètre (${JSON.stringify(lus)})`);
  // La vigne : un brouillon, jusqu'à « Bâtir ».
  const etat = () => lire(() => { const { partie: q } = window.jeu.session; return { vus: q.etat.traces.filter((x) => x.type === 'rang_vigne').length, bâtis: q.monde.traces.filter((x) => x.type === 'rang_vigne').length, trace: q.enTrace }; });
  const pareil = async (vus, batis, trace, quoi) => { const e = await etat(); verifier(e.vus === vus && e.bâtis === batis && e.trace === trace, `${quoi} (${JSON.stringify(e)})`); };
  await t.main.laCase('champs', 'Vigne');
  await t.main.clic('.ligne-k', 'Rang de vigne');
  await t.main.clic('.fort-k');
  await o.autour({ x: (p.libre[0].x + p.libre[1].x) / 2, y: p.libre[0].y }, 6);
  for (const q of p.libre) await t.toucher(await o.m(q.x, q.y));
  await pareil(2, 1, true, 'le rang est tracé, et pas dans la partie');
  verifier(/6 m.*12.*6/.test(await o.bandeau()), `six mètres, douze plants, six bûches (${await o.bandeau()})`);
  await photo('vigne-tracee');
  await t.main.clic('.outils .revenir');
  await pareil(1, 1, false, 'effacé');
  await lire(() => window.jeu.session.refaire());
  await attendre(400);
  await pareil(2, 1, true, 'Refaire le rend, toujours à bâtir');
  await t.main.clic('.outils .terminer');
  await pareil(2, 2, false, 'Bâtir le commande');
  // Un rang en terre : il ne se déplace pas, et l'arracher se demande.
  await t.main.barre();
  await t.main.ouvrir();
  await t.main.section('clotures');
  await o.autour({ x: (p.rang[0].x + p.rang[1].x) / 2, y: p.rang[0].y }, 6);
  await t.toucher(await o.m((p.rang[0].x + p.rang[1].x) / 2, p.rang[0].y));
  const menu = await lire(() => [...document.querySelectorAll('.case-m')].filter((x) => x.offsetParent).map((x) => x.textContent.trim()));
  verifier(menu.includes('Arracher') && !menu.includes('Déplacer'), `le petit menu de la vigne (${menu})`);
  await t.main.agir('Arracher');
  verifier(/Arracher cette vigne/.test(await lire(() => document.querySelector('.modif-k')?.innerText ?? '')), 'Arracher demande Oui');
  await photo('vigne-arracher');
  await pareil(2, 2, false, 'rien n’est encore arraché');
  await t.main.barre();
  // La fenêtre de chaque atelier, en Agir.
  await t.bouton('Agir', '.outils');
  await lire(() => { const { session: s } = window.jeu; const id = s.partie.etat.maisons.at(-1).id; if (!s.toits.has(id)) s.basculerToitDe(id); });
  for (const [type, dit, d] of [['petite_serre', /Légumes/, 5], ['pressoir', /Vin/, 5], ['four_verrier', /Verre à vitres/, 5], ['table_couture', /Habit/, 3], ['pupitre_copiste', /Livre/, 3], ['etabli_orfevre', /Anneau|Bracelet|bijou/i, 3]]) {
    const q = p.lieux[type];
    await o.autour(q, d);
    await attendre(700);
    await ouvrirAtelier(o, q);
    const dite = await lire(() => document.querySelector('.atelier').innerText.replace(/\s+/g, ' '));
    verifier(dit.test(dite), `la fenêtre de ${type} (${dite})`);
    await photo(`atelier-${type}`);
    await o.page.keyboard.press('Escape');
    await o.page.locator('.atelier').waitFor({ state: 'hidden', timeout: 5000 });
  }
  const milieu = { x: (p.rang[0].x + p.rang[1].x) / 2, y: p.rang[0].y };
  await o.autour(milieu, 5);
  await attendre(700);
  await t.derouler(await o.m(milieu.x, milieu.y));
  verifier(/Tailler ce rang/.test(await t.crans()), `la fiche du rang (${await t.crans()})`);
  await photo('fiche-vigne');
  await o.contexte.close();
  console.log(`Productions : leur place et leur prix dans le tiroir, la vigne en brouillon, les fiches des ateliers (${vue}).`);
}

let caves = null;
async function preparerVin() {
  if (caves) return caves;
  const v = await createServer({ logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
  const [M, c, V] = await Promise.all(['/src/modele/index.ts', '/src/carte/index.ts', '/src/jeu/banc/vin.ts'].map((x) => v.ssrLoadModule(x)));
  M.brancherCarte(c.generateur, c.climatPour);
  const texte = (nom, e) => JSON.stringify({ nom, partie: M.serialiser(e) });
  const { e, ...lieux } = V.deQuoiEmbouteiller();
  const r = { fetes: texte('Deux fêtes', V.deuxFetes(6)), sans: texte('Sans bouteilles', V.deuxFetes(0)), pressoir: texte('Le pressoir', e), presser: texte('De quoi presser', V.deQuoiPresser()), lieux };
  await v.close();
  return (caves = r);
}
let pleines = null;
async function preparerPleines() {
  if (pleines) return pleines;
  const v = await createServer({ logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
  const [M, c, R] = await Promise.all(['/src/modele/index.ts', '/src/carte/index.ts', '/src/jeu/banc/reserves-pleines.ts'].map((x) => v.ssrLoadModule(x)));
  M.brancherCarte(c.generateur, c.climatPour);
  const texte = (nom, e) => JSON.stringify({ nom, partie: M.serialiser(e) });
  const { e, rangees, pre } = R.troisRangees();
  const coffres = Object.fromEntries([500, 5000, 46050].map((n) => { const t = R.tresor(n); return [n, { texte: texte(`Or ${n}`, t.e), coffres: t.coffres, tas: t.tas, sacs: t.sacs }]; }));
  const tas = [500, 5000, 30000].map((n) => { const t = R.tasSeul(n); return { n, ou: t.ou, texte: texte(`Tas ${n}`, t.e) }; });
  const r = { rangees: texte('Trois rangées', e), lieux: rangees, pre, coffres, tas };
  await v.close();
  return (pleines = r);
}
/** Les réserves à l'unité près : vides, à moitié, pleines ; les coffres que l'on ouvre et ferme ; l'or par terre à 500, 5 000 et 30 000 pièces. */
async function reservesPleines(vue) {
  const d = await preparerPleines();
  const TAILLES = { portrait: [['390', 390, 844], ['320', 320, 568]], paysage: [['844', 844, 390], ['568', 568, 320]], ordinateur: [['1366', 1366, 768]] }[vue].filter(([t]) => !options.taille || t === options.taille);
  for (const [taille, width, height] of TAILLES) {
    const ouvrir = async (partie) => { const o = await paysNeuf(vue, 'reservespleines', undefined, partie); await o.page.setViewportSize({ width, height }); await o.lire(() => window.jeu.session.partie.reglerVitesse(0)); await o.attendre(400); return o; };
    const photo = async (o, nom) => { await o.t.net(`réserves ${taille}, ${nom}`); await o.attendre(300); await o.page.screenshot({ path: join(sortie, `reservespleines-${taille}-${nom}.png`) }); };
    let o = await ouvrir(d.rangees);
    // Par groupes de quatre réserves, les trois rangées ensemble.
    for (let k = 0; k < d.lieux[0].length; k += 4) {
      const g = d.lieux.flatMap((l) => l.slice(k, k + 4)); const [x0, x1] = [Math.min(...g.map((q) => q.ou.x)) - 1.5, Math.max(...g.map((q) => q.ou.x)) + 1.5];
      await o.autour({ x: (x0 + x1) / 2, y: d.pre.y + 5 }, Math.max(4.6, (x1 - x0) / 2));
      await photo(o, `rangees-${k / 4 + 1}`);
    }
    // On prend une bouteille : il en reste une de moins à l'écran, et rien d'autre ne bouge.
    const casier = d.lieux[2][0];
    const montrees = () => o.lire((id) => Object.values(window.jeu.moteur.recolte.gardes.get(id).stock).reduce((a, b) => a + b, 0), casier.id);
    verifier((await montrees()) === 24, `le casier plein montre vingt-quatre bouteilles (${await montrees()})`);
    await o.autour(casier.ou, 1.6);
    await photo(o, 'casier-24');
    await o.lire((id) => { const { session: s } = window.jeu; const e = s.partie.etat; s.partie.vivre({ ...e, simulation: { ...e.simulation, stocks: e.simulation.stocks.map((x) => (x.objetId === id ? { ...x, contenu: { ...x.contenu, vin_bouteille: x.contenu.vin_bouteille - 1 } } : x)) } }); s.version++; }, casier.id);
    await o.page.waitForTimeout(700);
    verifier((await montrees()) === 23, `une bouteille de moins se voit (${await montrees()})`);
    await photo(o, 'casier-23');
    // Construire montre les meubles neufs : leurs noms entiers, leurs images garnies.
    await auNiveau(o.lire, 12);
    await o.t.main.section('ranger');
    await o.attendre(400);
    for (const [caseK, noms] of [['Provisions', ['Gros tonneau ouvert', 'Tonneau à robinet', 'Barre à viande', 'Couronne à viande', 'Cordes à viande', 'Table à fromages']], ['Trésor', ['Sac de pièces', 'Tas d’or']]]) {
      await o.t.main.clic('.case-k', caseK);
      await o.attendre(900);
      const liste = await o.lire(() => document.querySelector('.liste-k').innerText);
      for (const n of noms) verifier(liste.includes(n), `« ${n} » dans ${caseK}`);
      await o.lire((n) => [...document.querySelectorAll('.ligne-k')].find((x) => x.textContent.includes(n))?.scrollIntoView({ block: 'start' }), noms[0]);
      await o.attendre(600);
      await photo(o, `construire-${caseK === 'Trésor' ? 'tresor' : 'provisions'}`);
      await o.t.main.clic('.retour-k');
      await o.attendre(300);
    }
    await o.contexte.close();
    for (const { n, ou, texte } of d.tas) { o = await ouvrir(texte); await o.autour(ou, 1.9); await photo(o, `tas-${n}`); await o.contexte.close(); }
    for (const [n, t] of Object.entries(d.coffres)) {
      o = await ouvrir(t.texte);
      const montre = () => o.lire(() => { const { recolte: r } = window.jeu.moteur; return [...r.gardes.values()].reduce((a, g) => a + (g.stock?.pieces ?? 0), 0); });
      const vu = await montre(); const du = Number(n);
      verifier(Math.abs(vu - du) <= du * 0.04, `${n} pièces : on en voit autant, au trait près (${vu})`);
      const c = t.coffres;
      await o.autour({ x: (c[0].ou.x + c[5].ou.x) / 2, y: c[0].ou.y + 2.2 }, vue === 'paysage' ? 2.7 : 4.2);
      await photo(o, `or-${n}`);
      if (n === '5000') {
        // On touche le coffre, puis « Fermer » : il reste fermé ; « Ouvrir » : il reste ouvert. Pas une pièce ne bouge.
        const pieces = () => o.lire(() => window.jeu.session.partie.etat.simulation.pieces);
        const avant = await pieces(); const cible = c[4];
        // Construire : un appui long sur le coffre, et « Fermer » est dans son menu, en entier.
        if (vue !== 'ordinateur') {
          await o.autour(cible.ou, 3);
          const q = await o.m(cible.ou.x, cible.ou.y);
          await o.lire((p) => window.jeu.session.modifier(p), q);
          await o.attendre(500);
          const noms = await toutSeVoit(o.lire);
          verifier(noms.includes('Fermer') && noms.includes('Déplacer'), `« Fermer » dans le menu de Construire (${noms})`);
          await photo(o, 'menu-construire');
        }
        await o.lire(() => window.jeu.session.changerOutil('agir'));
        await o.attendre(300);
        for (const mot of ['Fermer le coffre', 'Ouvrir le coffre']) {
          await o.autour(cible.ou, 3);
          await o.t.derouler(await o.m(cible.ou.x, cible.ou.y));
          if (mot === 'Fermer le coffre') await photo(o, 'menu-coffre');
          if (mot === 'Ouvrir le coffre') { await o.t.cran('Détails'); await o.attendre(500); await photo(o, 'details-coffre'); await o.page.keyboard.press('Escape'); await o.attendre(400); await o.t.derouler(await o.m(cible.ou.x, cible.ou.y)); }
          const carte = await o.t.crans();
          verifier(carte.includes(mot), `« ${mot} » est proposé (${carte})`);
          await o.t.cran(mot);
          await o.attendre(400);
          verifier((await o.lire((id) => !!window.jeu.session.partie.etat.meubles.find((m) => m.id === id).ouvert, cible.id)) === mot.startsWith('Ouvrir') && (await pieces()) === avant, `« ${mot} » : il reste comme on l’a laissé, et pas une pièce ne bouge`);
          await photo(o, mot.startsWith('Fermer') ? 'coffre-ferme' : 'coffre-ouvert');
        }
      }
      await o.contexte.close();
    }
  }
  console.log(`Réserves pleines (${vue}).`);
}
/** Le vin en bouteilles : au pressoir, à côté de la cuve ; la fiche du casier ; puis le vin d'une fête et des noces, choisi sur une ligne, à toutes les tailles d'écran. */
async function vinAuChoix(vue) {
  const d = await preparerVin();
  const TAILLES = { portrait: [['390', 390, 844], ['320', 320, 568]], paysage: [['844', 844, 390], ['568', 568, 320]], ordinateur: [['1366', 1366, 768]] }[vue].filter(([t]) => !options.taille || t === options.taille);
  const net = (x) => x.replace(/[\s\u00a0\u202f]+/g, ' ');
  for (const [taille, width, height] of TAILLES) {
    const ouvrir = async (partie) => { const o = await paysNeuf(vue, 'vin', undefined, partie); await o.page.setViewportSize({ width, height }); await o.lire(() => window.jeu.session.partie.reglerVitesse(0)); await o.attendre(400); return o; };
    const photo = (o, nom) => o.page.screenshot({ path: join(sortie, `vin-${taille}-${nom}.png`) });
    const avoir = (o) => o.lire(() => { const t = {}; for (const x of window.jeu.session.partie.etat.simulation.stocks) for (const r of ['vin', 'vin_bouteille']) t[r] = (t[r] ?? 0) + (x.contenu[r] ?? 0); return t; });
    /** La ligne entière dans la page, chaque choix au doigt : 44 px, et aucun mot coupé. */
    const tient = async (o, quoi) => {
      const mal = await o.lire(() => {
        const c = document.querySelector('.royaume .contenu').getBoundingClientRect();
        return [...document.querySelectorAll('.vin-fete, .vin-fete *')].filter((e) => { const r = e.getBoundingClientRect(); return r.right > c.right + 0.5 || r.left < c.left - 0.5 || (e.matches('button') && (r.height < 43.5 || r.width < 43.5)) || e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline'; }).map((e) => e.textContent);
      });
      verifier(!mal.length, `${quoi} tient (${mal.join(' ; ')})`);
    };
    const ligne = async (o) => net(await o.page.locator('.royaume .vin-fete').innerText());
    const choisir = async (o, cle) => { await toucherCle(o, cle); await o.attendre(300); await o.lire(() => document.querySelector('.royaume .vin-fete').scrollIntoView({ block: 'center', behavior: 'instant' })); };
    const presse = (o, cle) => o.page.locator(`.royaume [data-cle="${cle}"]`).getAttribute('aria-pressed');
    const ecran = async (o, rubrique, nom) => { if (!(await o.page.locator('.royaume').isVisible())) { await o.lire(() => window.jeu.session.ouvrirRoyaume()); await o.attendre(500); } await versPage(o, rubrique, nom); await o.attendre(400); };
    const deplier = async (o) => { await o.lire(() => document.querySelector('.royaume [data-cle="rangee/a-faire"][aria-expanded="false"]')?.click()); await o.attendre(300); };
    let o = await ouvrir(d.fetes);
    // Dans Aujourd'hui : « Aucun » d'avance, et ce que coûte et apporte chaque choix.
    await o.lire(() => window.jeu.session.ouvrirRoyaume());
    await o.attendre(500);
    await o.lire(() => document.querySelector('.royaume .vin-fete').scrollIntoView({ block: 'center', behavior: 'instant' }));
    verifier((await ligne(o)) === 'Vin Aucun Ordinaire Le meilleur On trinque à l’eau' && (await presse(o, 'richesse/fete/vin/aucun')) === 'true', `« Aucun » d’avance (${await ligne(o)})`);
    await tient(o, 'la ligne du vin');
    await photo(o, 'aujourdhui');
    // Dans Mon rang, on choisit, puis l'on fête : il part ce qui était affiché.
    await ecran(o, 'Mon rang', 'Rang');
    await deplier(o);
    await choisir(o, 'rang/fete/vin/ordinaire');
    verifier(/4 verres au tonneau\. Moitié plus d’entrain$/.test(await ligne(o)), `l’ordinaire (${await ligne(o)})`);
    await photo(o, 'rang-ordinaire');
    await choisir(o, 'rang/fete/vin/meilleur');
    verifier(/1 bouteille, la plus vieille\. Deux fois plus d’entrain$/.test(await ligne(o)), `le meilleur (${await ligne(o)})`);
    await tient(o, 'le meilleur');
    await photo(o, 'rang-meilleur');
    const avant = await avoir(o);
    await toucherCle(o, 'rang/fete');
    await o.attendre(400);
    const apres = await avoir(o);
    verifier(Math.abs(avant.vin_bouteille - apres.vin_bouteille - 1) < 1e-6 && Math.abs(avant.vin - apres.vin) < 1e-6, `une bouteille, et rien d’autre (${JSON.stringify([avant, apres])})`);
    await photo(o, 'rang-fetee');
    // Les noces : la même ligne, sous le jour.
    await ecran(o, 'Gens', 'Ma famille');
    await deplier(o);
    await o.page.locator('.royaume .vin-fete').waitFor({ timeout: 5000 });
    verifier((await presse(o, 'noces/vin/aucun')) === 'true', 'aux noces, « Aucun » d’avance');
    await choisir(o, 'noces/vin/meilleur');
    verifier((await o.lire(() => window.jeu.session.partie.etat.simulation.lignee.noces.vin)) === 'meilleur', 'le vin des noces est retenu');
    await tient(o, 'la ligne des noces');
    await photo(o, 'noces');
    await o.contexte.close();
    // Pas de bouteilles : on le dit, et la fête attend.
    o = await ouvrir(d.sans);
    await ecran(o, 'Mon rang', 'Rang');
    await deplier(o);
    await choisir(o, 'rang/fete/vin/meilleur');
    verifier(await o.page.locator('.royaume [data-cle="rang/fete"]').isDisabled() && /Il faut 1 bouteille de vin pour tous, et il n’en reste pas/.test(net(await o.page.locator('.royaume .contenu').innerText())), 'sans bouteilles, « Fêter » attend et dit pourquoi');
    await photo(o, 'sans-bouteilles');
    await o.contexte.close();
    // Au pressoir, à côté de la cuve ; puis le casier.
    o = await ouvrir(d.pressoir);
    await o.t.bouton('Agir', '.outils');
    await o.autour(d.lieux.pressoir, 5);
    await o.attendre(700);
    await ouvrirAtelier(o, d.lieux.pressoir);
    verifier(/Bouteilles.*Vin en bouteilles/i.test(net(await o.page.locator('.atelier').innerText())), 'le pressoir met en bouteilles');
    await photo(o, 'pressoir');
    const sous = await o.lire(() => { const b = document.querySelector('.atelier [data-cle="commander/vin_bouteille"]'); b.scrollIntoView({ block: 'center', behavior: 'instant' }); const r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); });
    verifier(sous, 'rien ne couvre « Commander »');
    await o.attendre(400);
    // Du doigt, jamais à la souris sur un téléphone : le jeu passerait en mode clavier, et la barre du bas pousserait le bouton entre l'appui et le lâcher.
    const commander = o.page.locator('.atelier [data-cle="commander/vin_bouteille"]');
    await (o.ordi ? commander.click() : commander.tap());
    await o.attendre(500);
    const commande = net(await o.page.locator('.atelier').innerText());
    verifier(/Pendant ce temps, le vin se fait dans la cuve : encore \d jours/.test(commande) && await o.lire(() => window.jeu.session.partie.etat.simulation.fours.fournees.map((f) => f.recette).sort().join() === 'vin,vin_bouteille'), `on met en bouteilles à côté de la cuve (${commande})`);
    verifier(/Tu t’y mets/.test(await o.lire(() => window.jeu.session.message?.texte ?? '')), 'et l’on dit que c’est commencé');
    await o.lire(() => document.querySelector('.atelier [data-cle="ouvrage/cours"]').scrollIntoView({ block: 'center', behavior: 'instant' }));
    await photo(o, 'pressoir-deux');
    await o.page.keyboard.press('Escape');
    await o.lire(() => { const { session: s } = window.jeu; const id = s.partie.etat.maisons.at(-1).id; if (!s.toits.has(id)) s.basculerToitDe(id); });
    await o.autour(d.lieux.casier, 3);
    await o.attendre(700);
    await o.t.derouler(await o.m(d.lieux.casier.x, d.lieux.casier.y));
    await o.t.cran('Détails');
    await o.attendre(300);
    await photo(o, 'casier');
    { const dit = net(await o.page.locator('body').innerText()); verifier(/Casier à vin/.test(dit) && /12 bouteilles de vin/.test(dit) && /En bouteilles, il se bonifie deux fois plus vite : déjà 80 % de valeur en plus/.test(dit), `la fiche du casier (${dit.slice(0, 600)})`); }
    await o.contexte.close();
    // « Les deux », jusqu'à ce que donne une cuvée ; au-delà, on dit combien.
    o = await ouvrir(d.presser);
    await o.t.bouton('Agir', '.outils');
    await o.autour(d.lieux.pressoir, 5);
    await o.attendre(700);
    await ouvrirAtelier(o, d.lieux.pressoir);
    const toucher = async (cle) => { const b = o.page.locator(`.atelier [data-cle="${cle}"]`); await b.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' })); await o.attendre(400); await (o.ordi ? b.click() : b.tap()); await o.attendre(300); };
    const fenetre = async () => net(await o.page.locator('.atelier').innerText());
    await toucher('chose/vin_bouteille');
    for (let k = 1; k < 6; k++) await toucher('combien/+');
    verifier(/Commander les deux/.test(await fenetre()), `six fois : une cuvée suffit (${await fenetre()})`);
    await toucher('combien/+');
    verifier(/Une seule cuvée à la fois : avec ce que tu as, demande-le 6 fois au plus/.test(await fenetre()) && !/Commander les deux/.test(await fenetre()), `sept fois : on dit combien (${await fenetre()})`);
    await o.page.locator('.atelier .manque-r', { hasText: 'cuvée' }).evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await photo(o, 'une-cuvee');
    await o.contexte.close();
  }
  console.log(`Le vin : en bouteilles à côté de la cuve, au casier, et choisi pour une fête et des noces (${vue}).`);
}

let garderobes = null;
/** Un voisinage qui regarde l'habit, une garde-robe complète, une réserve pleine, et une partie du jeu en ligne d'avant les habits. */
async function preparerHabits() {
  if (garderobes) return garderobes;
  const v = await createServer({ logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
  const [M, c, H] = await Promise.all(['/src/modele/index.ts', '/src/carte/index.ts', '/src/jeu/banc/habits.ts'].map((x) => v.ssrLoadModule(x)));
  M.brancherCarte(c.generateur, c.climatPour);
  const texte = (nom, e) => JSON.stringify({ nom, partie: M.serialiser(e) });
  const peu = { habits_metier: 2, habits_chauds: 1, manteaux: 1, capuchons: 1, bijoux_collier_argent: 1, bijoux_bracelet_cuivre: 1, bijoux_argent: 2 };
  const tout = { vetements: 1, habits_metier: 3, habits_chauds: 1, beaux_habits: 1, habits_noblesse: 1, habits_cour: 1, manteaux: 1, capuchons: 1, chapeaux: 1, chaperons: 1, bijoux_anneau_cuivre: 1, bijoux_bracelet_cuivre: 1, bijoux_argent: 1, bijoux_bracelet_argent: 1, bijoux_anneau_or: 1, bijoux_collier_argent: 1, bijoux_diademe_lapis: 1, bijoux: 1, bijoux_bracelet_or: 1, bijoux_emeraude: 1, bijoux_collier_lapis: 1, bijoux_bracelet_emeraude: 1, bijoux_diamant: 1, bijoux_couronne: 1 };
  const { parties } = JSON.parse(readFileSync(new URL('../tests/interface/parties-v6-000.json', import.meta.url), 'utf8'));
  const r = {
    peu: texte('Les habits', H.avecEnReserve(H.unVoisinageRegardant(4), peu)), tout: texte('La garde-robe', H.avecEnReserve(H.unVoisinageRegardant(4), tout)), rien: texte('Rien en réserve', H.unVoisinageRegardant(4)), nu: texte('Sans habit', H.vetir(H.unVoisinageRegardant(4), 0)),
    gage: texte('En gage', H.enGage(H.avecEnReserve(H.unVoisinageRegardant(4), peu), 'bijoux_collier_argent', 'bijoux_argent')),
    pleine: texte('Réserve pleine', H.avecEnReserve(H.unVoisinageRegardant(4, false), { habits_metier: 1 })), ancienne: JSON.stringify({ nom: 'Avant les habits', partie: parties['rang 4'] }), aubin: H.AUBIN,
  };
  await v.close();
  return (garderobes = r);
}
/** La page Équipement : les outils seuls au début ; puis les six places, qui ne bougent jamais, et comment on te reçoit ; « Équipement » dans la fiche de quelqu'un ; la ligne d'« Aujourd'hui » ; une ancienne partie. */
async function equipement(vue) {
  const g = await preparerHabits();
  const TAILLES = { portrait: [['360', 360, 780], ['320', 320, 568]], paysage: [['780', 780, 360]], ordinateur: [['1366', 1366, 768]] }[vue].filter(([t]) => !options.taille || t === options.taille);
  let o;
  const page = async () => (await o.page.locator('.royaume .contenu').innerText()).replace(/\s+/g, ' ');
  const ecran = async (rubrique, nom) => { if (!(await o.page.locator('.royaume').isVisible())) { await o.lire(() => window.jeu.session.ouvrirRoyaume()); await o.attendre(500); } await versPage(o, rubrique, nom); await o.attendre(500); };
  const partie = async (texte) => { o = await paysNeuf(vue, 'equipement', undefined, texte); await o.lire(() => window.jeu.session.partie.reglerVitesse(0)); };
  const portes = (id = 'joueur') => o.lire((x) => { const { roles: r } = window.jeu.session.partie.etat.simulation; return { habit: r.habits?.[x], manteau: r.fourres?.[x], ...r.parures?.[x] }; }, id);
  /** Les six cases, telles qu'elles se voient ; `choix` : celles du choix aussi. */
  const six = (choix) => o.lire((c0) => [...document.querySelectorAll(`.places-porte > .case-std${c0 ? ', .choix-porte > .case-std' : ''}`)].map((c) => { const r = c.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map((n) => Math.round(n * 10) / 10).join(); }), choix);
  /** Touche ce bouton là où il est, et vérifie que les six cases n'ont pas bougé : aussitôt, puis une fois la page relue. */
  const surPlace = async (cle) => {
    await o.lire((c) => document.querySelector(`.royaume [data-cle="${c}"]`).scrollIntoView({ block: 'nearest', behavior: 'instant' }), cle);
    await o.attendre(150);
    const choix = cle.startsWith('mettre/');
    const avant = await six(choix);
    verifier(choix ? avant.length > 6 : avant.length === 6, `six cases (${avant.length})`);
    const r = await o.lire((c) => { const q = document.querySelector(`.royaume [data-cle="${c}"]`).getBoundingClientRect(); return { x: q.x + q.width / 2, y: q.y + q.height / 2 }; }, cle);
    await toucherRecu(o, cle, () => o.t.toucher(r));
    for (const ms of [60, 400]) { await o.attendre(ms); const apres = await six(choix); verifier(apres.join(' ') === avant.join(' '), `rien ne bouge quand on touche « ${cle} » (${avant.join(' ')} → ${apres.join(' ')})`); }
  };
  /** Rien ne déborde, rien n'est coupé, et chaque bouton fait au moins 44 px. */
  const tient = async (quoi) => {
    const x = await o.lire(() => {
      const c = document.querySelector('.royaume .contenu');
      const l = c.scrollWidth > c.clientWidth + 1 ? [`déborde de ${c.scrollWidth - c.clientWidth}`] : [];
      for (const b of c.querySelectorAll('button')) { const r = b.getBoundingClientRect(); if (r.width && (r.height < 43.5 || r.width < 43.5)) l.push(`${b.textContent} : ${Math.round(r.width)} × ${Math.round(r.height)}`); }
      for (const e of c.querySelectorAll('.case-std :is(b, em), .recu-std > span, .vaut-recu > span')) { const m = document.createRange(); m.selectNodeContents(e); const [r, z] = [m.getBoundingClientRect(), (e.closest('.case-std') ?? e.closest('.recu-std > span') ?? e.parentElement).getBoundingClientRect()]; const mou = e.closest('.recu-std') ? 3 : 0.5; if (r.bottom > z.bottom + mou || r.top < z.top - mou || r.right > z.right + 0.5 || r.left < z.left - 0.5) l.push(`« ${e.textContent} » sort de sa case`); }
      return l;
    });
    verifier(!x.length, `${quoi} tient (${x.join(' ; ')})`);
  };
  const photo = async (nom, taille) => {
    for (const moment of ['jour', 'nuit']) {
      await o.lire((m) => { const { documentElement: r } = document; r.style.transition = 'none'; if (!Object.hasOwn(r, 'dataset')) Object.defineProperty(r, 'dataset', { value: { ...r.dataset } }); r.setAttribute('data-moment', m); }, moment);
      await o.attendre(120);
      await o.page.screenshot({ path: join(sortie, `equipement-${taille}-${nom}-${moment}.png`) });
    }
    await o.lire(() => document.documentElement.setAttribute('data-moment', 'jour'));
  };
  const enHaut = () => o.lire(() => { document.querySelector('.royaume .contenu').scrollTop = 0; });

  for (const [taille, width, height] of TAILLES) {
    const partieA = async (texte) => { await partie(texte); await o.page.setViewportSize({ width, height }); await o.attendre(400); };
    // Une partie neuve : la page d'avant, sous son nouveau nom.
    await partieA();
    await ecran('Domaine', 'Équipement');
    verifier(/^Équipement .*Pêche Ligne à pêche/.test(await page()) && !/Habits|reçoit/.test(await page()), `partie neuve : les outils seuls (${await page()})`);
    await tient('la partie neuve');
    await photo('neuve', taille);
    await o.contexte.close();

    // Une famille refuse : « Aujourd'hui » le dit et mène à l'habit ; on en change, elle reçoit de nouveau.
    await partieA(g.peu);
    await o.lire(() => window.jeu.session.ouvrirRoyaume());
    await o.attendre(600);
    verifier(/Les \S+ refusent de te parler Mets au moins un habit de gens de métier : tu en as un en réserve Voir/.test(await page()), `« Aujourd’hui » le dit (${await page()})`);
    await o.lire(() => document.querySelector('.royaume [data-cle="jour/habit"]').scrollIntoView({ block: 'center' }));
    await photo('aujourdhui', taille);
    await toucherCle(o, 'jour/habit');
    await o.attendre(700);
    verifier(/^Équipement /.test(await page()) && (await o.page.locator('.royaume [data-cle="place/joueur/habit"][aria-expanded="true"]').count()) === 1, `elle mène à l’habit (${await page()})`);
    verifier(/Habit trop simple .*refusent de te parler\. Mets au moins un habit de gens de métier : tu en as un en réserve/.test(await page()) && (await o.page.locator('[data-cle="place/joueur/habit"].mal-r').count()) === 1, 'en rouge à sa place, et dessous');
    verifier(!(await o.page.locator('.royaume [data-cle="rangee/a-faire"]').count()) || !/habit/i.test(await o.page.locator('.royaume .a-faire-r').innerText()), '« À faire » ne parle que d’outils');
    await enHaut();
    await photo('refus-haut', taille);
    await tient('le refus');
    await o.lire(() => document.querySelector('.recu-std').scrollIntoView({ block: 'end' }));
    await photo('refus', taille);
    await surPlace('mettre/joueur/habits_metier');
    verifier((await portes()).habit === 'habits_metier' && !/refuse|trop simple/.test(await page()) && /attendent un habit de bourgeois : en attendant, 5 % plus cher/.test(await page().then((t) => t.replace(/\s/g, ' '))), `elle reçoit de nouveau (${await page()})`);
    await photo('recu', taille);
    // Chaque place : ouvrir, mettre, enlever. Rien ne bouge, et tout retourne en réserve.
    for (const [place, objet] of [['tete', 'capuchons'], ['cou', 'bijoux_collier_argent'], ['manteau', 'manteaux'], ['poignet', 'bijoux_bracelet_cuivre'], ['doigt', 'bijoux_argent'], ['habit', 'habits_chauds']]) {
      await surPlace(`place/joueur/${place}`);
      await surPlace(`mettre/joueur/${objet}`);
      verifier((await portes())[place] === objet, `${place} : ${objet} (${JSON.stringify(await portes())})`);
    }
    verifier(/6 sur 6/.test(await page()), 'six sur six');
    await tient('six sur six');
    await enHaut();
    await photo('six', taille);
    await surPlace('mettre/joueur/habits_chauds');
    verifier((await portes()).habit === undefined && /5 sur 6/.test(await page()), 'toucher encore l’enlève');
    await surPlace('place/joueur/cou');
    await surPlace('mettre/joueur/bijoux_collier_argent');
    // Tout en bas de la page, refermer le choix ne la fait pas glisser.
    await o.lire(() => { const c = document.querySelector('.royaume .contenu'); c.scrollTop = c.scrollHeight; });
    await surPlace('place/joueur/cou');
    await surPlace('place/joueur/manteau');

    // Quelqu'un de chez toi : le bouton, les mêmes six places, et son portrait qui suit.
    await ecran('Gens', 'Mes gens');
    const portrait = (id) => o.lire((x) => document.querySelector(`.royaume [data-cle="gens-fiche/${x}"] canvas`).toDataURL(), id);
    await toucherCle(o, `gens-fiche/${g.aubin}`);
    await o.attendre(400);
    const nu = await portrait(g.aubin);
    await toucherCle(o, `equipement/${g.aubin}`);
    await o.attendre(300);
    verifier(/Ses habits et bijoux/.test(await page()), `ses habits s’ouvrent dans sa fiche (${await page()})`);
    await surPlace(`place/${g.aubin}/habit`);
    await surPlace(`mettre/${g.aubin}/habits_paysan`);
    await surPlace(`place/${g.aubin}/doigt`);
    await surPlace(`mettre/${g.aubin}/bijoux_argent`);
    const siens = await portes(g.aubin);
    verifier(siens.habit === 'habits_paysan' && siens.doigt === 'bijoux_argent' && /Paysan libre/.test(await page()), `il les porte (${JSON.stringify(siens)})`);
    verifier((await portrait(g.aubin)) !== nu, 'son portrait a changé d’habit');
    await tient('la fiche de quelqu’un');
    await o.lire((x) => document.querySelector(`.royaume [data-cle="gens-fiche/${x}"]`).scrollIntoView({ block: 'start' }), g.aubin);
    await photo('quelquun', taille);
    // « Équipement » dans ta propre fiche mène à la page ; ton portrait suit aussi.
    await toucherCle(o, 'gens-fiche/joueur');
    await o.attendre(300);
    const moi = await portrait('joueur');
    await toucherCle(o, 'equipement/joueur');
    await o.attendre(600);
    verifier(/^Équipement /.test(await page()), 'ta fiche mène à Équipement');
    await surPlace('mettre/joueur/habits_metier');
    await ecran('Gens', 'Mes gens');
    verifier((await portrait('joueur')) !== moi, 'ton portrait a changé d’habit');
    await o.contexte.close();

    // Toute la garde-robe : chaque place montre les siens, à la même taille.
    await partieA(g.tout);
    await ecran('Domaine', 'Équipement');
    for (const [place, n] of [['tete', 6], ['cou', 3], ['habit', 7], ['poignet', 4], ['doigt', 4]]) {
      await surPlace(`place/joueur/${place}`);
      verifier((await o.page.locator('.choix-porte > .case-std').count()) === n, `${place} : ${n} choix`);
      await tient(`la garde-robe, ${place}`);
      await o.lire(() => document.querySelector('.places-porte').scrollIntoView({ block: 'start' }));
      await photo(`garde-robe-${place}`, taille);
    }
    for (const x of ['bijoux_couronne', 'bijoux_collier_lapis', 'habits_cour', 'bijoux_bracelet_emeraude', 'bijoux']) {
      const place = { bijoux_couronne: 'tete', bijoux_collier_lapis: 'cou', habits_cour: 'habit', bijoux_bracelet_emeraude: 'poignet', bijoux: 'doigt' }[x];
      if (!(await o.page.locator(`[data-cle="place/joueur/${place}"][aria-expanded="true"]`).count())) await surPlace(`place/joueur/${place}`);
      await surPlace(`mettre/joueur/${x}`);
    }
    verifier(/Reçu partout Gens/.test(await page()), `reçu partout (${await page()})`);
    await tient('la haute noblesse');
    await enHaut();
    await photo('noble', taille);
    await o.contexte.close();

    // Rien en réserve : on ne le dit que là ; aucune fabrication, aucun conseil.
    await partieA(g.rien);
    await ecran('Domaine', 'Équipement');
    await surPlace('place/joueur/cou');
    verifier(/Rien en réserve\./.test(await page()) && !/orfèvre|cou(?:dre|ture)|fabriqu/i.test(await o.page.locator('.places-porte').innerText()), `rien en réserve (${await page()})`);
    await photo('rien', taille);
    await o.contexte.close();

    // Refusé sans avoir rien à mettre : c'est dit, et la page l'explique.
    await partieA(g.nu);
    await o.lire(() => { const { partie } = window.jeu.session; const e = partie.etat; const { habits, ...roles } = e.simulation.roles; partie.vivre({ ...e, simulation: { ...e.simulation, roles } }); });
    await o.lire(() => window.jeu.session.ouvrirRoyaume());
    await o.attendre(600);
    await toucherCle(o, 'jour/habit');
    await o.attendre(700);
    verifier(/Rien de mis .*Rien en réserve\. .*refusent de te parler\. Mets au moins un habit de gens de métier : tu pourras en coudre un au niveau \d+/.test(await page()), `refusé sans rien à mettre (${await page()})`);
    await tient('refusé sans rien à mettre');
    // La phrase la plus longue : elle se lit en entier, sans rien pousser hors de l'écran, et les cases restent où elles sont.
    await surPlace('place/joueur/manteau');
    await o.lire(() => document.querySelector('.refuse-recu').scrollIntoView({ block: 'end' }));
    const phrase = await o.lire(() => { const [r, c] = ['.refuse-recu', '.royaume .contenu'].map((q) => document.querySelector(q).getBoundingClientRect()); return r.left >= c.left && r.right <= c.right && r.bottom <= c.bottom + 1 && r.top >= c.top; });
    verifier(phrase, 'la phrase du refus se lit en entier');
    await photo('nu', taille);
    await o.contexte.close();

    // Un bijou en gage : un cadenas à sa place, il ne se met pas, et la ligne mène au prêt.
    await partieA(g.gage);
    await ecran('Domaine', 'Équipement');
    await surPlace('place/joueur/cou');
    verifier(/Cou en gage/.test(await page()) && /Argent en gage En gage chez le prêteur Rembourse pour le porter Voir/.test(await page()), `le collier en gage (${await page()})`);
    await tient('un collier en gage');
    await o.lire(() => document.querySelector('.places-porte').scrollIntoView({ block: 'start' }));
    await photo('gage', taille);
    const cadenas = await o.lire(() => { const r = document.querySelector('.cadenas-porte').parentElement.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await o.t.toucher(cadenas);
    await o.attendre(400);
    verifier((await portes()).cou === undefined, 'toucher le cadenas ne met rien');
    await surPlace('place/joueur/doigt');
    await surPlace('mettre/joueur/bijoux_argent');
    verifier((await portes()).doigt === 'bijoux_argent' && (await o.page.locator('.cadenas-porte').count()) === 1, 'l’autre anneau se met, celui en gage reste');
    await tient('un anneau mis, l’autre en gage');
    await toucherCle(o, 'gage/joueur/voir');
    await o.attendre(600);
    verifier(/^Prêts /.test(await page()), `la ligne mène au prêt (${await page()})`);
    await o.contexte.close();

    // Réserve pleine : ce que l'on enlève reste dans les bras, c'est dit, et on peut le remettre.
    await partieA(g.pleine);
    await ecran('Domaine', 'Équipement');
    await surPlace('place/joueur/habit');
    await surPlace('mettre/joueur/habits_metier');
    verifier(/dans tes bras : il n’y a plus de place/.test(await o.page.locator('.reponse-r:not(.voix-r)').innerText()), 'les bras pleins se disent');
    await photo('pleine', taille);
    await surPlace('mettre/joueur/habits_paysan');
    verifier((await portes()).habit === 'habits_paysan', 'l’habit gardé dans les bras se remet');
    await o.contexte.close();

    // Une partie du jeu en ligne, d'avant les habits : celui de son rang est là, et son manteau.
    await partieA(g.ancienne);
    await ecran('Domaine', 'Équipement');
    const anciens = await portes();
    verifier(anciens.habit === 'beaux_habits' && anciens.manteau === 'manteaux' && /2 sur 6/.test(await page()), `une ancienne partie (${JSON.stringify(anciens)}, ${await page()})`);
    await tient('une ancienne partie');
    await photo('ancienne', taille);
    await o.contexte.close();
  }
  console.log(`Équipement : partie neuve, refus, six places, quelqu’un, garde-robe, réserve pleine, bijou en gage, ancienne partie (${vue}).`);
}

/**
 * À l'ordinateur, Espace relance ou arrête le temps. Juste après un clic, elle ne rappuie jamais sur le bouton cliqué, même si la fenêtre s'est redessinée pendant ce clic ;
 * au clavier seul, elle appuie sur le bouton choisi avec Tab, une fois (`src/jeu/interface/tenirClavier.ts`).
 */
async function espace() {
  const v = await createServer({ logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
  const [M, c, S, D, F, V] = await Promise.all(['/src/modele/index.ts', '/src/carte/index.ts', '/src/simulation/index.ts', '/src/jeu/banc/domaine.ts', '/src/jeu/banc/ferme.ts', '/src/jeu/banc/village.ts'].map((x) => v.ssrLoadModule(x)));
  M.brancherCarte(c.generateur, c.climatPour);
  const d = D.domaine();
  let e = V.auDebutDe(V.unVillage(6), 'ordinaire');
  e = { ...e, simulation: { ...e.simulation, pieces: 3000, familles: { ...e.simulation.familles, prochaine: Number.MAX_SAFE_INTEGER } } };
  e = F.donner(F.donner(e, 'pain', 150, { x: d.o.x + 12, y: d.o.y + 10 }), 'laine', 40, { x: d.o.x + 14, y: d.o.y + 9 });
  e = F.engager(e, 'paysan', { x: d.o.x + 10, y: d.o.y + 8 });
  e = D.jusqua(e, (x) => x.horloge.heure > 14 && x.horloge.heure < 16, 48);
  await v.close();
  const o = await paysNeuf('ordinateur', 'espace', undefined, JSON.stringify({ nom: 'Le village', partie: M.serialiser({ ...e, horloge: { ...e.horloge, vitesse: 0 } }) }));
  const { page, t, lire, photo } = o;
  page.setDefaultTimeout(8000);
  const vitesse = () => lire(() => window.jeu.session.partie.etat.horloge.vitesse);
  const pause = () => lire(() => window.jeu.session.partie.reglerVitesse(0));
  /** Ce qui ne change que par un geste du joueur : ses pièces, ses matières, ses réglages, ce qui est bâti, ses ordres, et ce qui est ouvert à l'écran. */
  const engage = () => lire(() => {
    const { session: s } = window.jeu;
    const { simulation: q, ...plan } = s.partie.etat;
    const res = {};
    for (const x of [...q.stocks.map((y) => y.contenu), ...q.personnes.map((y) => y.porte)]) for (const [r, n] of Object.entries(x)) res[r] = Math.round(((res[r] ?? 0) + n) * 10) / 10;
    return JSON.stringify({ pieces: q.pieces, res: ['laine', 'bois', 'pierre'].map((r) => res[r]), etal: q.familles?.village?.etal, impots: q.familles?.village?.impots, commandes: q.familles?.village?.commandes?.length, zones: q.familles?.village?.zones, bati: [plan.maisons, plan.exterieurs.length, plan.meubles.length], ordres: q.personnes.find((p) => p.statut === 'joueur').ordres.map((x) => x.id), entrepots: q.entrepots, fours: (q.fours?.fournees ?? []).length, range: q.rangeSeul });
  });
  /** Ce que l'on voit de la fenêtre : appuyer deux fois sur une rangée la replie. */
  const vu = (sel) => lire((x) => { const f = document.querySelector(x); return f && !f.hidden ? JSON.stringify([...f.querySelectorAll('[aria-expanded], [aria-pressed]')].map((b) => [b.dataset.cle, b.getAttribute('aria-expanded'), b.getAttribute('aria-pressed')])) + f.querySelectorAll('button').length : 'fermée'; }, sel);
  const rates = [];
  /** `fenetre` : celle que l'on regarde. `sel` : le bouton. `engageant` : il change la partie ; sinon, il change la fenêtre. */
  const cliquer = async (nom, fenetre, sel, engageant = true, preparer = null) => {
    await pause();
    if (preparer) await preparer();
    const mesurer = async () => (engageant === 'texte' ? page.locator(fenetre).innerText().catch(() => 'fermée') : engageant ? engage() : vu(fenetre));
    // La page peut se redessiner à tout moment : d'un seul geste, sans attendre.
    await page.locator(sel).first().evaluate((x) => x.scrollIntoView({ block: 'nearest' }));
    const avant = await mesurer();
    await page.locator(sel).first().click();
    await o.attendre(700);
    const apres = await mesurer();
    if (apres === avant) rates.push(`${nom} : le clic ne fait rien`);
    const ouverte = await page.locator(fenetre).isVisible();
    await page.keyboard.press('Space');
    await o.attendre(500);
    const [fin, va] = [await mesurer(), await vitesse()];
    if (fin !== apres) rates.push(`${nom} : Espace a rappuyé sur le bouton (${apres.slice(0, 160)} puis ${fin.slice(0, 160)})`);
    if (ouverte && !(await page.locator(fenetre).isVisible())) rates.push(`${nom} : Espace a fermé la fenêtre`);
    if (!va) rates.push(`${nom} : Espace n’a pas relancé le temps`);
    await pause();
    await o.attendre(300);
  };
  /** Au clavier seul : Tab jusqu'au bouton, Espace ; il s'active une fois, et garde le clavier. */
  const auClavier = async (nom, fenetre, sel, engageant = true) => {
    await pause();
    const mesurer = async () => (engageant ? engage() : vu(fenetre));
    const la = () => lire((x) => document.activeElement?.matches(x) ?? false, sel);
    for (let k = 0; k < 250 && !(await la()); k++) await page.keyboard.press('Tab');
    if (!(await la())) return void rates.push(`${nom} : Tab ne mène pas au bouton`);
    const avant = await mesurer();
    await page.keyboard.press('Space');
    await o.attendre(700);
    if ((await mesurer()) === avant) rates.push(`${nom} : au clavier, Espace n’active pas le bouton`);
    if (await vitesse()) rates.push(`${nom} : au clavier, Espace a aussi relancé le temps`);
    return lire(() => document.activeElement?.dataset?.cle ?? document.activeElement?.tagName);
  };
  const cle = (f, x) => `${f} [data-cle="${x}"]:not([disabled])`;
  await pause();

  // Royaume, Commerce, Au village : acheter du pain, puis commander un meuble.
  const royaume = async () => { if (!(await page.locator('.royaume').isVisible())) await t.bouton('Royaume', '.outils'); };
  await royaume();
  // La bulle d'une rubrique, ouverte à la souris : Espace n'y choisit rien.
  await page.locator('.royaume .onglets button', { hasText: 'Argent' }).click();
  await o.attendre(300);
  const page0 = await lire(() => document.querySelector('.royaume .contenu').getAttribute('aria-label'));
  await page.keyboard.press('Space');
  await o.attendre(400);
  if ((await lire(() => document.querySelector('.royaume .contenu').getAttribute('aria-label'))) !== page0) rates.push('La bulle : Espace a choisi une page');
  if (!(await vitesse())) rates.push('La bulle : Espace n’a pas relancé le temps');
  await pause();
  if (await page.locator('.bulle-r').isVisible()) { await page.keyboard.press('Escape'); await o.attendre(200); }
  await royaume();
  await versPage(o, 'Argent', 'Commerce');
  // On vient de choisir une page dans la bulle : le clavier ne revient pas au bouton de la rubrique.
  await page.keyboard.press('Space');
  await o.attendre(300);
  if (await page.locator('.bulle-r').isVisible()) { rates.push('Choisir une page : Espace a rouvert la bulle'); await page.keyboard.press('Escape'); await o.attendre(200); }
  await pause();
  const pain = await lire(() => window.jeu.session.partie.etat.simulation.familles.familles.find((f) => f.metier === 'boulanger').id);
  /** Royaume, Commerce, Au village, et ce volet ; rouvert s'il s'est fermé entre-temps. */
  const auVillage = async (volet) => {
    await royaume();
    if (!(await page.locator(cle('.royaume', 'commerce/village')).isVisible())) await versPage(o, 'Argent', 'Commerce');
    await page.locator(cle('.royaume', 'commerce/village')).click();
    await page.locator(cle('.royaume', `volet/${volet}`)).click();
    await o.attendre(300);
  };
  const unPain = async () => { await auVillage('acheter'); await page.locator(`.royaume [data-cle^="village/${pain}/pain"]`).last().click(); await o.attendre(300); };
  const payer = cle('.royaume', `village/acheter/${pain}/pain`);
  await cliquer('Commerce, payer', '.royaume', payer, true, unPain);
  await photo('commerce');
  await unPain();
  await auClavier('Commerce, payer', '.royaume', payer);
  await cliquer('Commerce, un de plus', '.royaume', `.royaume [data-cle="village/${pain}/pain/plus"]`, 'texte', unPain);
  await cliquer('Commerce, commander', '.royaume', '.royaume [data-cle^="commander/"]:not([disabled]):not([data-cle="commander/chercher"])', true, () => auVillage('commander'));
  if (await page.locator('.royaume').isVisible()) await page.locator('.royaume .retour').first().click();
  await o.attendre(300);

  // La petite carte d'une famille : une rangée se déplie, un cadeau se donne.
  const loue = await lire(() => window.jeu.session.partie.etat.simulation.familles.familles.at(-1).id);
  await lire((id) => { const { session: s } = window.jeu; s.changerOutil('agir'); s.familles.ouvrir(id, true); }, loue);
  await page.waitForSelector('.carte-famille:visible', { timeout: 8000 });
  await o.attendre(700);
  await cliquer('Carte d’une famille, une rangée', '.carte-famille', '.carte-famille [data-cle^="pli/"]', false);
  await photo('carte-famille');
  /** La carte, neuve : ce qui y était ouvert est refermé. */
  const saCarte = async () => { await lire(() => window.jeu.session.familles.fermer()); await o.attendre(300); await lire((id) => window.jeu.session.familles.ouvrir(id, true), loue); await page.waitForSelector('.carte-famille:visible'); await o.attendre(700); };
  await cliquer('Carte d’une famille, renvoyer', '.carte-famille', cle('.carte-famille', 'renvoyer'), 'texte', saCarte);
  const depart = () => lire((id) => !!window.jeu.session.partie.etat.simulation.familles.familles.find((f) => f.id === id).compte.part, loue);
  await saCarte();
  await page.locator(cle('.carte-famille', 'renvoyer')).click();
  await o.attendre(900);
  await page.keyboard.press('Space');
  await o.attendre(500);
  if (await depart()) rates.push('Carte d’une famille : Espace a répondu « Oui » à la question');
  await pause();
  await saCarte();
  await auClavier('Carte d’une famille, une rangée', '.carte-famille', '.carte-famille [data-cle^="pli/"]', false);
  await lire(() => window.jeu.session.familles.fermer());
  await o.attendre(300);

  // « Ce que je fais » : la case « ranger ».
  await lire(() => window.jeu.session.montrerFile(true));
  await page.waitForSelector('.carte-file:visible', { timeout: 8000 });
  await o.attendre(600);
  await cliquer('Ce que je fais, une rangée', '.carte-file', '.carte-file [data-cle^="file/pli-"]', false);
  await photo('ce-que-je-fais');
  await auClavier('Ce que je fais, une rangée', '.carte-file', '.carte-file [data-cle^="file/pli-"]', false);
  await lire(() => window.jeu.session.montrerFile(false));
  await o.attendre(300);

  // Construire : la liste des modèles, puis le petit menu d'une chose bâtie.
  await t.bouton('Construire', '.outils');
  await o.attendre(500);
  await page.locator('.cases-k button:visible').first().click();
  await o.attendre(500);
  if (await page.locator('.ligne-k').count() > 1) {
    await cliquer('Construire, un modèle', '.liste-k', '.liste-k .ligne-k[aria-pressed="false"]', false);
    await photo('construire');
    await auClavier('Construire, un modèle', '.liste-k', '.liste-k .ligne-k[aria-pressed="false"]', false);
  } else rates.push(`Construire : pas de liste (${await lire(() => [...document.querySelectorAll('.jeu > *, .racine > *')].map((x) => x.className).join(' '))})`);
  // Le petit menu d'une chose bâtie : le puits, à la souris. Un clic le fait tourner ou le déplace ; puis la question avant de démolir.
  const menuDuPuits = async () => {
    if (await lire(() => window.jeu.session.visite)) await t.bouton('Construire', '.outils');
    await o.autour(d.puits, 7);
    await lire(() => { const { session: s } = window.jeu; const p = s.partie.etat.exterieurs.find((x) => x.type === 'puits'); s.ouvrir(null); s.construire.question = null; s.selection.choisir({ genre: 'exterieur', exterieurId: p.id }); s.version++; });
    await page.waitForSelector('.modif-k:visible');
    await o.attendre(400);
  };
  await menuDuPuits();
  await photo('petit-menu');
  const demolir = '.modif-k .oter-k:not([disabled])';
  await cliquer('Petit menu, démolir', '.modif-k', demolir, 'texte', menuDuPuits);

  // Une fenêtre qui s'ouvre après un clic : Espace n'y répond pas, Entrée vaut toujours son bouton principal.
  const demander = () => lire(() => { window.reponses = []; window.jeu.session.confirmer('Un essai ?', 'Rien ne sera perdu.', 'Oui', (x) => window.reponses.push(x)); });
  await page.mouse.click(640, 90);
  await o.attendre(300);
  await demander();
  await page.waitForSelector('.dialogue:visible');
  await page.keyboard.press('Space');
  await o.attendre(300);
  if (!(await page.locator('.dialogue').count())) rates.push('Une fenêtre : Espace y a répondu');
  await photo('fenetre');
  await page.keyboard.press('Enter');
  await o.attendre(300);
  if (await page.locator('.dialogue').count()) rates.push('Une fenêtre : Entrée ne vaut plus le bouton principal');
  verifier(!rates.length, `Espace après un clic :\n  ${rates.join('\n  ')}`);
  await o.contexte.close();
  console.log('Espace relance le temps après un clic, et n’appuie que sur ce que l’on a choisi au clavier.');
}

/**
 * Placer un meuble déjà fait : la pastille sur sa case, la ligne « En réserve », « Rien à payer », Bâtir, Annuler ; puis la ligne de la page Réserves, et « Voir ».
 */
/** L'établi d'orfèvre et ses montures : les sections, « Le tout », la file, le compteur qui s'arrête, et la famille « Montures » dans Réserves. Aux deux plus petites tailles aussi. */
async function montures(vue) {
  const v = await createServer({ logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
  const [M, c, A, F] = await Promise.all(['/src/modele/index.ts', '/src/carte/index.ts', '/src/jeu/banc/ateliers.ts', '/src/jeu/banc/ferme.ts'].map((x) => v.ssrLoadModule(x)));
  M.brancherCarte(c.generateur, c.climatPour);
  const x = A.unAtelier('etabli_orfevre', { garni: false });
  const garni = Object.entries({ or: 12, argent: 6, cuivre: 4, lapis_brut: 12, emeraude: 9, diamant: 1, monture_cercle_argent: 1 }).reduce((e, [r, q], i) => F.donner(e, r, q, { x: x.p.x + 3.4 + (i % 3), y: x.p.y + 3 + i }), x.e);
  await v.close();
  // Du pain pour plus de cent jours : à 568 pixels, trois chiffres tiennent dans la barre du haut.
  const e = garni;
  const texte = JSON.stringify({ nom: 'L’orfèvre', partie: M.serialiser(e) });
  const net = (s) => s.replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ');
  const tailles = { portrait: [[360, 780], [320, 568]], paysage: [[844, 390], [568, 320]], ordinateur: [[1366, 768]] }[vue];
  for (const [l, h] of tailles) {
    const o = await paysNeuf(vue, `montures-${l}x${h}`, undefined, texte);
    const { page, t, lire, photo, attendre } = o;
    await page.setViewportSize({ width: l, height: h });
    await lire(() => window.jeu.session.partie.reglerVitesse(0));
    await t.bouton('Agir', '.outils');
    await lire((id) => { const { session: s } = window.jeu; if (!s.toits.has(id)) s.basculerToitDe(id); }, x.maison);
    await o.autour(x.p, 4);
    await attendre(500);
    await ouvrirAtelier(o, x.p);
    const titres = await lire(() => [...document.querySelectorAll('.atelier section > h2')].map((e) => e.textContent));
    verifier(titres.join() === 'Tête,Cou,Poignet,Doigt,Montures,Pierres à tailler', `les sections (${titres})`);
    await photo('haut');
    // Rien ne déborde, et aucun mot n'est coupé dans les lignes.
    const deborde = await lire(() => { const f = document.querySelector('.atelier'); return [...f.querySelectorAll('.nom-atelier b, .mats-atelier, .infos-atelier, .geste-r, .doux')].filter((e) => e.offsetParent && (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline' || e.getBoundingClientRect().right > f.getBoundingClientRect().right + 1)).map((e) => e.textContent); });
    verifier(!deborde.length, `rien ne déborde (${deborde})`);
    await lire(() => [...document.querySelectorAll('.atelier section > h2')].find((e) => e.textContent === 'Montures').scrollIntoView({ block: 'center' }));
    await photo('montures');
    // Le compteur : trois couronnes d'un coup.
    await toucherAtelier(o, 'chose/bijou_couronne_montee');
    for (let k = 0; k < 2; k++) { await toucherAtelier(o, 'combien/+'); await attendre(520); }
    verifier(/3 au plus d’un coup : l’établi fait neuf cercles d’or à la fois/.test(net(await page.locator('.detail-atelier').innerText())) && await page.locator('.atelier [data-cle="combien/+"]').isDisabled(), 'le compteur s’arrête, et dit pourquoi');
    await photo('couronnes');
    await toucherAtelier(o, 'chose/bijou_couronne_montee');
    await attendre(520);
    // « Le tout » : deux chaînes, deux lapis, un collier.
    const cle = 'deux/bijou_collier_lapis_monte';
    verifier(net(await page.locator(`.atelier [data-cle="${cle}"]`).innerText()) === 'Le tout', 'le bouton dit « Le tout »');
    await toucherAtelier(o, cle);
    await attendre(300);
    await photo('question');
    await toucherAtelier(o, `oui/${cle}`);
    await attendre(600);
    await lire(() => { document.querySelector('.tiroir > .place').scrollTop = 0; });
    const file = await lire(() => { const f = window.jeu.session.partie.etat.simulation.fours; return [...f.fournees, ...f.file].map((y) => y.recette).join(); });
    verifier(file === 'monture_chaine,monture_chaine,taille_lapis,bijou_collier_lapis_monte', `tout est commandé, dans l’ordre (${file})`);
    await photo('file');
    await o.passer(24 * 9, () => (window.jeu.session.partie.etat.simulation.bilan.fabrique.bijoux_collier_lapis ?? 0) > 0);
    verifier(await lire(() => window.jeu.session.partie.etat.simulation.bilan.fabrique.monture_chaine === 2), 'le collier est fait, avec ses deux chaînes');
    await lire(() => window.jeu.session.partie.reglerVitesse(0));
    await lire(() => { window.jeu.session.ouvrir(null); });
    await t.main.barre();
    await t.bouton('Royaume', '.outils');
    await versPage(o, 'Domaine', 'Réserves');
    const page2 = net(await page.locator('.royaume .contenu').innerText());
    verifier(/Montures.*Cercles d’argent/.test(page2), `Réserves : une famille « Montures » (${page2.slice(0, 500)})`);
    await lire(() => [...document.querySelectorAll('.royaume h2')].find((e) => e.textContent === 'Montures').scrollIntoView({ block: 'center' }));
    await photo('reserves');
    await o.contexte.close();
  }
  console.log(`Les montures : sections, compteur, « Le tout », la file jusqu’au collier, Réserves (${vue}).`);
}
async function reserve(vue) {
  const v = await createServer({ logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
  const [M, c, A] = await Promise.all(['/src/modele/index.ts', '/src/carte/index.ts', '/src/jeu/banc/ateliers.ts'].map((x) => v.ssrLoadModule(x)));
  M.brancherCarte(c.generateur, c.climatPour);
  const pays = A.paysEnReserve();
  await v.close();
  const o = await paysNeuf(vue, 'reserve', undefined, JSON.stringify({ nom: 'Le grenier', partie: M.serialiser(pays.e) }));
  const { page, t, lire, photo, attendre } = o;
  const net = (x) => x.replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ');
  if (vue === 'portrait') await page.setViewportSize({ width: 360, height: 780 });
  const la = () => lire(() => { const { partie: p } = window.jeu.session; const { simulation: s, meubles } = p.etat; return { ranges: s.ranges.map((r) => r.id), poses: meubles.filter((m) => m.id.startsWith('essai-')).map((m) => m.id), pieces: s.pieces, chantiers: s.chantiers.length }; });
  const depart = await la();
  const centre = { x: pays.o.x + 5.5, y: pays.o.y + 5 };
  await o.autour(centre, 6);

  // La pastille : elle se lit en entier, sur la case, et la voix la dit.
  await t.main.section('decorer');
  await attendre(400);
  const pastilles = await lire(() => [...document.querySelectorAll('.gardes-k')].filter((x) => x.offsetParent).map((x) => { const [a, b] = [x.getBoundingClientRect(), x.closest('.case-k').getBoundingClientRect()]; return { texte: x.textContent, coupe: x.scrollWidth > x.clientWidth, dedans: a.left >= b.left && a.right <= b.right && a.bottom <= b.bottom, voix: x.closest('.case-k').getAttribute('aria-label') }; }));
  verifier(pastilles.length === 1 && net(pastilles[0].texte) === '2 en réserve' && !pastilles[0].coupe && pastilles[0].dedans && /en réserve$/.test(pastilles[0].voix), `une pastille sur sa case (${JSON.stringify(pastilles)})`);
  await photo('pastille');
  await t.main.clic('.case-k', 'Au mur');
  await attendre(400);
  const liste = net(await lire(() => document.querySelector('.liste-k').innerText));
  verifier(/Tapisserie En réserve/.test(liste) && /Ramure de cerf En réserve/.test(liste) && !/À l’atelier/.test(liste), `la tapisserie redevient choisissable, une seule fois (${liste})`);
  await t.main.clic('.ligne-k', 'Ramure de cerf');
  await attendre(300);
  verifier(/Rien à payer/.test(net(await lire(() => document.querySelector('.pied-k').innerText))), 'sous la liste : « Rien à payer »');
  await photo('liste');
  await t.main.clic('.fort-k');
  await attendre(900);
  await lire((p) => window.jeu.session.placement.viser(p), { x: pays.o.x + 7.6, y: pays.o.y + 2.25 });
  await attendre(500);
  verifier(/Ramure de cerf Rien à payer/.test(net(await lire(() => document.querySelector('.ligne-prix-k').innerText))), `la ligne du prix (${await o.bandeau()})`);
  await photo('en-main');
  await t.main.clic('.outils .terminer');
  await attendre(700);
  const pose = await la();
  verifier(pose.poses.join() === 'essai-1' && pose.pieces === depart.pieces && !(await lire(() => window.jeu.session.main)), `posé, sans rien payer, et plus rien en main (${JSON.stringify(pose)})`);
  verifier(/On va le chercher/.test(await page.locator('.annonces').innerText()), `on dit qu’on va le chercher (${await page.locator('.annonces').innerText()})`);
  await lire(() => window.jeu.session.partie.annuler());
  await attendre(500);
  verifier((await la()).poses.length === 0 && (await la()).ranges.length === depart.ranges.length, 'annuler : il est toujours en réserve');
  // Pour de bon, cette fois, et le temps passe.
  await lire(() => window.jeu.session.partie.refaire());
  await o.passer(30, () => !window.jeu.session.partie.etat.simulation.ranges.some((r) => r.id === 'essai-1'));
  verifier(await lire(() => window.jeu.session.partie.etat.simulation.faits.some((f) => f.id === 'essai-1')), 'il est à sa place');
  await lire(() => window.jeu.session.partie.reglerVitesse(0));

  // Royaume, Réserves : une seule ligne, « Voir ».
  await t.main.barre();
  await t.bouton('Royaume', '.outils');
  await versPage(o, 'Domaine', 'Réserves');
  const texte = net(await page.locator('.royaume .contenu').innerText());
  verifier(/Meubles en réserve : 3 Tapisserie et coffre \(2\)/.test(texte) && texte.split('Meubles en réserve').length === 2, `une seule ligne (${texte.slice(0, 400)})`);
  await photo('page-reserves');
  const voir = page.locator('.royaume [data-cle="meubles-faits"]');
  await (o.ordi ? voir.click() : voir.tap());
  await attendre(700);
  verifier(await lire(() => window.jeu.session.tiroir === 'construire' && [...document.querySelectorAll('.gardes-k')].some((x) => x.offsetParent)), '« Voir » ouvre Construire là où sont les pastilles');
  await photo('voir');
  await o.contexte.close();
  console.log(`Un meuble en réserve : la pastille, « Rien à payer », posé, annulé, reposé ; « Voir » depuis la page Réserves (${vue}).`);
}

let neufsPrets = null;
async function preparerNeufs() {
  if (neufsPrets) return neufsPrets;
  const v = await createServer({ logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
  const [M, c, N] = await Promise.all(['/src/modele/index.ts', '/src/carte/index.ts', '/src/jeu/banc/meubles-neufs.ts'].map((x) => v.ssrLoadModule(x)));
  M.brancherCarte(c.generateur, c.climatPour);
  const texte = (nom, e) => JSON.stringify({ nom, partie: M.serialiser(e) });
  const { e, riches, presentoirs, pre } = N.rangees();
  const logis = [0, 1, 2, 3].map((r) => { const l = N.maisonNeuve(r); return { maison: l.maison, pose: l.pose, chambre: l.chambre, salle: l.salle, poele: l.cle(27, 18), paravent: l.cle(33.4, 18.2), dehors: l.cle(33, 14), coin: l.cle(24, 15), jour: N.chauffe(l, 8, 11), nuit: N.laNuit(r) }; });
  neufsPrets = { rangees: texte('Les meubles neufs', e), riches, presentoirs, pre, logis };
  await v.close();
  return neufsPrets;
}
/** Les vingt-huit dessins, de jour et de nuit ; le poêle, le paravent et les lits où l'on dort à deux ; les présentoirs vides et pleins ; et le choix de la richesse dans Construire. */
async function meublesNeufs(vue) {
  const d = await preparerNeufs();
  const TAILLES = { portrait: [['390', 390, 844], ['320', 320, 568]], paysage: [['844', 844, 390], ['568', 568, 320]], ordinateur: [['1366', 1366, 768]] }[vue].filter(([t]) => !options.taille || t === options.taille);
  const o = await paysNeuf(vue, 'meublesneufs', undefined, d.rangees);
  const { page, lire, attendre } = o;
  await lire(() => { const { moteur } = window.jeu; const rendre = moteur.rendre.bind(moteur); window.neufs = []; moteur.rendre = (e, c, a, t) => rendre(e, c, { ...a, toitsOuverts: window.neufs }, t); });
  const depart = await lire(() => { window.jeu.session.partie.reglerVitesse(0); return window.jeu.session.partie.etat; });
  const mettre = (e, ouverts = []) => lire(([x, l]) => { const { session: s } = window.jeu; window.neufs = l; s.partie.remplacer(x); s.version++; }, [e, ouverts]);
  const poser = async () => { await attendre(900); await page.waitForFunction(() => window.jeu.moteur.pret(), null, { timeout: 20000 }).catch(() => remarques.add(`Le moteur ne se dit jamais prêt (meublesneufs ${vue})`)); await attendre(400); };
  const aLHeure = (e, heure) => ({ ...e, horloge: { ...e.horloge, heure, vitesse: 0 } });
  /** Clarté moyenne (0..255) de petits carrés de sol ; `chaud` : de combien le rouge y dépasse le bleu. */
  const clartes = async (points, chaud = false) => {
    const places = await Promise.all(points.map((q) => o.m(q.x, q.y)));
    const url = `data:image/png;base64,${(await page.screenshot()).toString('base64')}`;
    return lire(async ([u, l, chaud]) => {
      const i = new Image(); i.src = u; await i.decode();
      const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(i, 0, 0);
      const k = i.width / innerWidth;
      return l.map((q) => { const { data } = x.getImageData(Math.round(q.x * k) - 8, Math.round(q.y * k) - 8, 17, 17); let t = 0; for (let j = 0; j < data.length; j += 4) t += chaud ? data[j] - data[j + 2] : (data[j] * 3 + data[j + 1] * 6 + data[j + 2]) / 10; return Math.round(t / (data.length / 4)); });
    }, [url, places, chaud]);
  };
  for (const [taille, width, height] of TAILLES) {
    await page.setViewportSize({ width, height });
    const large = width > height;
    const photo = async (nom) => { await o.t.net(`meubles neufs ${taille}, ${nom}`); await page.screenshot({ path: join(sortie, `meublesneufs-${taille}-${nom}.png`) }); };
    await mettre(depart); await attendre(300);
    const rangs = d.riches; const milieu = (l) => ({ x: l.reduce((s, q) => s + q.ou.x, 0) / l.length, y: l.reduce((s, q) => s + q.ou.y, 0) / l.length });
    for (const [nom, heure] of [['jour', 12], ['nuit', 23]]) {
      await mettre(aLHeure(depart, heure));
      for (const [k, groupe] of [rangs.slice(0, 3), rangs.slice(3)].entries()) { await o.autour(milieu(groupe.flat()), large ? 3.4 : 6.2); await poser(); await photo(`richesses-${nom}-${k + 1}`); }
    }
    await mettre(aLHeure(depart, 12));
    await o.autour(milieu(d.presentoirs.flat()), large ? 3.9 : 4.2); await poser(); await photo('presentoirs');
    const vus = await lire((ids) => ids.map((l) => l.map((id) => Object.values(window.jeu.moteur.recolte.gardes.get(id)?.stock ?? {}).reduce((a, b) => a + b, 0))), d.presentoirs.map((l) => l.map((q) => q.id)));
    verifier(JSON.stringify(vus.map((l) => l[1])) === '[12,16,12,10]', `les présentoirs pleins montrent tout ce qu’ils gardent (${JSON.stringify(vus)})`);
    for (const r of [0, 3]) {
      const l = d.logis[r]; const ou = [l.maison];
      await mettre(l.jour, ou); await o.autour(milieu([{ ou: l.salle }, { ou: l.chambre }]), large ? 4 : 6.6); await poser(); await photo(`maison-jour-${r}`);
      await mettre(l.nuit, ou); await poser();
      const q = l.poele; const sol = await clartes([{ x: q.x, y: q.y + 1.5 }, { x: q.x - 1.7, y: q.y + 1.7 }, ...[-0.4, 0, 0.4].flatMap((x) => [{ x: l.paravent.x + x, y: l.paravent.y + 0.5 }, { x: l.paravent.x + x, y: l.paravent.y - 2.5 }])]);
      // Derrière le paravent, et aussi loin de la lanterne de l'autre côté.
      const [ombre, clair] = [0, 1].map((c) => (sol[2 + c] + sol[4 + c] + sol[6 + c]) / 3);
      const teintes = await clartes([{ x: q.x - 1.5, y: q.y }, { x: q.x, y: l.coin.y - 0.7 }], true);
      await photo(`maison-nuit-${r}`);
      if (process.env.ESSAI_MESURES) console.log(taille, r, JSON.stringify(sol));
      verifier(sol[0] > sol[1] + 15, `le feu du poêle sort devant lui, pas par ses coins (${sol})`);
      if (r === 3) verifier(clair > ombre + 8, `le paravent fait de l’ombre derrière lui (${sol})`);
      verifier(teintes[0] > 20 && teintes[1] < 0, `la lumière du poêle s’arrête au mur : dehors, la nuit reste bleue (${teintes})`);
      await o.autour(l.poele, 2.1); await poser(); await photo(`poele-nuit-${r}`);
      await o.autour({ x: l.chambre.x + 1.4, y: l.chambre.y - 1 }, 2.1); await poser(); await photo(`chambre-nuit-${r}`);
      await mettre(l.jour, []); await o.autour({ x: l.dehors.x, y: l.dehors.y }, 2.3); await poser(); await photo(`poulie-${r}`);
    }
    // Construire : une seule carte par meuble, ses quatre richesses dedans, leurs noms et leurs niveaux en entier.
    await mettre(aLHeure(depart, 12)); await auNiveau(lire, 30);
    for (const [section, caseK, noms] of [['dormir', 'Lits superposés', ['Lits superposés', 'Bons lits superposés', 'Beaux lits superposés', 'Superbes lits superposés']], ['cuisiner', 'Poêle', ['Poêle', 'Bon poêle', 'Beau poêle', 'Poêle superbe']], ['ranger', 'Présentoirs', ['Comptoir à outils', 'Table de présentation', 'Râtelier double', 'Armurier']]]) {
      await o.t.main.section(section); await attendre(400);
      await o.t.main.clic('.case-k', caseK); await attendre(900);
      const liste = await lire(() => document.querySelector('.liste-k').innerText);
      for (const n of noms) verifier(liste.includes(n), `« ${n} » dans ${caseK} (${liste})`);
      await photo(`construire-${section}`);
      await o.t.main.clic('.retour-k'); await attendre(300);
    }
    // « Ranger » : un meuble plein demande d'abord ; il va en réserve, son contenu reste à terre, et il attend sur sa case.
    const plein = d.presentoirs[3][1]; const malle = d.riches[1][2];
    const menu = async (q) => { await o.autour(q.ou, 2.6); const p = await o.m(q.ou.x, q.ou.y); await lire((x) => window.jeu.session.modifier(x), p); await attendre(500); };
    const garde = () => lire(() => window.jeu.session.partie.etat.simulation.ranges.map((r) => r.type).sort());
    const vivres = () => lire(() => window.jeu.session.partie.etat.simulation.stocks.reduce((n, x) => n + (x.contenu.fromage ?? 0) + (x.contenu.tissu ?? 0), 0));
    const avant = await garde(); const dedans = await vivres();
    await menu(malle); await photo('menu-ranger');
    await page.locator('.modif-k .case-m[data-cle="ranger"]').click(); await attendre(500);
    verifier((await garde()).length === avant.length + 1, 'la malle vide est rangée tout de suite');
    await photo('range');
    const pastille = await lire(() => { const x = [...document.querySelectorAll('.gardes-k')].find((q) => q.offsetParent); const r = document.createRange(); r.selectNodeContents(x); const [t, b] = [r.getBoundingClientRect(), x.getBoundingClientRect()]; return { texte: x.textContent, gauche: t.left - b.left, droite: b.right - t.right }; });
    verifier(pastille.gauche >= 1 && pastille.droite >= 1 && Math.abs(pastille.gauche - pastille.droite) < 2, `la pastille se lit en entier, au milieu (${JSON.stringify(pastille)})`);
    console.log(taille, JSON.stringify(pastille));
    // « Annuler » le rend à sa place, et « Refaire » le range de nouveau.
    const pose = () => lire((id) => { const e = window.jeu.session.partie.etat; const c = [...document.querySelectorAll('.case-k')].find((x) => x.querySelector('b, span:last-child') && /Malle basse/.test(x.innerText)); return [e.meubles.some((m) => m.id === id), /en réserve/.test(c?.innerText ?? '')]; }, malle.id);
    await o.t.bouton('Annuler', '.haut');
    // Le tiroir se remet à jour une fois par seconde.
    await page.waitForTimeout(1500);
    verifier(JSON.stringify(await pose()) === '[true,false]', `annulé, il est de nouveau à sa place, et plus en réserve (${await pose()})`);
    await o.t.bouton('Refaire', '.haut'); await attendre(500);
    verifier((await pose())[0] === false, 'refait, il est rangé');
    await menu(plein); await page.locator('.modif-k .case-m[data-cle="ranger"]').click(); await attendre(400);
    const question = await page.locator('.modif-k .question-cran').innerText();
    verifier(/à terre/.test(question) && (await garde()).length === avant.length + 1, `une question d’abord (${question})`);
    await photo('ranger-question');
    await page.locator('.modif-k .question-cran .oui-cran').click(); await attendre(500);
    verifier((await garde()).includes('presentoir_table') && Math.abs((await vivres()) - dedans) < 1e-6, 'rangée, et rien de ce qu’elle gardait n’est perdu');
    // On la retrouve : Ranger, Malle basse.
    await o.t.main.section('ranger'); await attendre(300); await o.t.main.clic('.case-k', 'Malle basse'); await attendre(700);
    verifier(/Belle malle basse/.test(await lire(() => document.querySelector('.liste-k').innerText)) && /en réserve/i.test(await lire(() => document.querySelector('.liste-k').innerText)), 'la belle malle est en tête de sa liste, « En réserve »');
    await photo('en-reserve');
    await o.t.main.clic('.retour-k');
    // Plus de place sous le toit : le bouton est grisé, et dit pourquoi.
    await lire(() => { const { session: s } = window.jeu; const e = s.partie.etat; const maisonId = e.maisons[0].id; s.partie.vivre({ ...e, simulation: { ...e.simulation, ranges: [...e.simulation.ranges, ...Array.from({ length: 300 }, (_, k) => ({ id: `meuble-${900000 + k}`, type: 'table_banquet', modele: 0, graine: 1, finition: 'serti', qualite: 1, maisonId: e.maisons[k % e.maisons.length].id ?? maisonId, depuis: 0 }))] } }); s.version++; });
    await menu(d.riches[1][3]);
    verifier((await page.locator('.modif-k .case-m[data-cle="ranger"]').getAttribute('aria-disabled')) === 'true', 'sans place, « Ranger » est grisé');
    await page.locator('.modif-k .case-m[data-cle="ranger"]').click({ force: true }); await attendre(300);
    verifier(/plus de place sous ton toit/.test((await page.locator('.modif-k .raison-m').innerText()).replace(/\u00a0/g, ' ')), 'et la raison est écrite dessous');
    await photo('ranger-gris');
    await lire(() => window.jeu.session.ouvrirConstruire()); await attendre(200);
    await lire(() => window.jeu.session.changerOutil('agir')); await attendre(300);
  }
  await o.contexte.close();
  console.log(`Sept meubles neufs en quatre richesses, quatre présentoirs, le poêle et le paravent la nuit (${vue}).`);
}

let sceneNoire = null;
async function preparerNoir() {
  if (sceneNoire) return sceneNoire;
  const v = await createServer({ logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
  const [M, c, N] = await Promise.all(['/src/modele/index.ts', '/src/carte/index.ts', '/src/jeu/banc/noir.ts'].map((x) => v.ssrLoadModule(x)));
  M.brancherCarte(c.generateur, c.climatPour);
  const s = N.noir();
  const { e, ...d } = s;
  const nuit = N.aLHeure(e, 23);
  const caves = { rien: N.enBas(s, -1), torche: N.enBas(s, -1, { porte: 'torche' }), simple: N.enBas(s, -1, { porte: 'lanterne' }), superbe: N.enBas(s, -1, { porte: 'lanterne', richesse: 3 }), posees: N.enBas(s, -1, { posees: true }), ouverte: N.enBas(s, -1, { porte: 'lanterne', richesse: 3, ouverte: true }), fond: N.enBas(s, -2, { porte: 'torche' }) };
  const lampes = { avec: N.dehorsLaNuit(s, true), sans: N.dehorsLaNuit(s, false), pleines: N.bougiesEnReserve(s, 3, 12), vides: N.bougiesEnReserve(s, 0, 0), choix: N.lanterneALaMain(s), aubin: N.AUBIN };
  sceneNoire = { d, lampes, texte: JSON.stringify({ nom: 'Clairval', partie: M.serialiser(nuit) }), nuit, portes: N.aLHeure(e, 23, [d.dedans, d.dehors]), jour: N.aLHeure(e, 12), caves };
  await v.close();
  return sceneNoire;
}
/**
 * La lumière et le noir (`#allume=maisons`) : dehors, rien ne traverse un mur, et la porte ouverte laisse passer ; au sous-sol, on ne voit
 * que ce qu'éclaire une lumière. Mesuré sur les pixels du jeu, à chaque format, puis photographié.
 */
async function noir(vue) {
  const { d, lampes, texte, nuit, portes, jour, caves } = await preparerNoir();
  const o = await paysNeuf(vue, 'noir', undefined, texte);
  const { page, lire, attendre } = o;
  const tailles = (o.ordi ? [[1366, 768]] : vue === 'paysage' ? [[844, 390], [568, 320]] : [[390, 844], [320, 568]]).filter(([l]) => !options.taille || Number(options.taille) === l);
  // Ce que le lot des étages fera : montrer un niveau. Ici, l'essai le demande lui-même au moteur.
  await lire((id) => {
    const { moteur } = window.jeu; const rendre = moteur.rendre.bind(moteur); window.noir = { n: 0, apercu: undefined, ouverts: [] };
    moteur.rendre = (e, c, a, t) => rendre(e, c, { ...a, toitsOuverts: window.noir.ouverts, ...(window.noir.n && { apercu: window.noir.apercu, etage: { lieu: id, n: window.noir.n } }) }, t);
  }, d.maison);
  const mettre = (e, n = 0, apercu, ouverts = []) => lire(([x, k, a, l]) => { const { session: s } = window.jeu; window.noir = { n: k, apercu: a, ouverts: l }; s.partie.remplacer(x); s.version++; }, [e, n, apercu, ouverts]);
  const poser = async () => { await attendre(900); await page.waitForFunction(() => window.jeu.moteur.pret(), null, { timeout: 20000 }).catch(() => remarques.add(`Le moteur ne se dit jamais prêt (noir ${vue})`)); await attendre(500); };
  /** Clarté moyenne (0..255) d'un carré de sol, sur l'image de l'écran. */
  const clartes = async (points) => {
    const places = await Promise.all(points.map((q) => o.m(q.x, q.y)));
    const url = `data:image/png;base64,${(await page.screenshot()).toString('base64')}`;
    return lire(async ([u, l]) => {
      const i = new Image(); i.src = u; await i.decode();
      const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(i, 0, 0);
      const k = i.width / innerWidth;
      return l.map((q) => { const { data } = x.getImageData(Math.round(q.x * k) - 4, Math.round(q.y * k) - 4, 9, 9); let t = 0; for (let j = 0; j < data.length; j += 4) t += (data[j] * 3 + data[j + 1] * 6 + data[j + 2]) / 10; return Math.round(t / (data.length / 4)); });
    }, [url, places]);
  };
  const ici = (x, y) => ({ x: d.milieu.x + x, y: d.milieu.y + y });
  for (const [l, h] of tailles) {
    await page.setViewportSize({ width: l, height: h });
    const photo = (quoi) => page.screenshot({ path: join(sortie, `noir-${vue}-${l}-${quoi}.png`) });
    await o.autour(ici(0, 0.6), h < l ? 4.2 : 7.2);
    await mettre(nuit); await poser();
    const ferme = await clartes([d.droite, ici(3.5, 0), ici(4.9, 1)]);
    await photo('01-nuit-toit');
    verifier(ferme[2] > ferme[1] + 15, `le lampadaire éclaire l’herbe, pas le toit (${ferme})`);
    await mettre(nuit, 0, undefined, [d.maison]); await poser();
    const dedans = await clartes([ici(3.3, 0), ici(3.3, 2), ici(1, 0), ici(4.9, 1)]);
    await photo('02-nuit-dedans');
    verifier(Math.abs(dedans[0] - dedans[1]) < 12 && dedans[3] > dedans[0], `rien du lampadaire dans la pièce : au pied du mur comme au coin (${dedans})`);
    const avant = await clartes([ici(0.9, 0.3)]);
    await mettre(portes, 0, undefined, [d.maison]); await poser();
    const apres = await clartes([ici(0.9, 0.3)]);
    await photo('03-nuit-portes');
    verifier(apres[0] > avant[0] + 4, `la porte ouverte laisse passer la lumière (${avant} puis ${apres})`);
    await mettre(jour, 0, undefined, [d.maison]); await poser(); await photo('04-jour');
    // Dehors, la nuit : sa lanterne éclaire l'herbe autour de lui, pas l'intérieur.
    const autourDeLui = [ici(2.9, 4.6), ici(1.5, 1.5)];
    await o.autour(ici(2, 3.2), h < l ? 4.2 : 7.2); // sur un écran bas, il serait sous le bord
    await mettre(lampes.sans, 0, undefined, [d.maison]); await poser();
    const sansLampe = await clartes(autourDeLui);
    await mettre(lampes.avec, 0, undefined, [d.maison]); await poser();
    const avecLampe = await clartes(autourDeLui);
    await photo('14-nuit-lampes');
    verifier(avecLampe[0] > sansLampe[0] + 12 && Math.abs(avecLampe[1] - sansLampe[1]) < 8, `dehors la nuit, sa lampe éclaire l’herbe et s’arrête au mur (${sansLampe} puis ${avecLampe})`);
    await o.autour(ici(0, 0.6), h < l ? 4.2 : 7.2);
    // Une lanterne posée chez soi : la toucher donne les trois choix ; éteinte, sa pièce est noire.
    await mettre(lampes.choix, 0, undefined, [d.maison]); await poser();
    const pied = [ici(-1, 0.6)];
    const allumee = await clartes(pied);
    await lire((id) => { const { session: s } = window.jeu; s.changerOutil('agir'); if (!s.toits.has(id)) s.basculerToitDe(id); const m = s.partie.etat.meubles.find((x) => x.type === 'lanterne'); const h = s.partie.etat.maisons.find((x) => x.id === id); s.derouler(s.camera.versEcran({ x: h.x + m.x, y: h.y + m.y })); }, d.maison);
    await o.t.ouvert(); await attendre(400);
    await photo('19-lanterne-choix');
    verifier(await lire(() => /Toute la nuit/.test(document.querySelector('.roulette').innerText)), 'les trois choix se lisent en entier');
    const choix = await o.t.crans();
    verifier(/^Lanterne.*Automatique.*Toute la nuit.*Éteinte/.test(choix), `la lanterne posée a ses trois choix (${choix})`);
    await o.t.cran('Éteinte');
    await attendre(300); await poser();
    const noire = await clartes(pied);
    await photo('20-lanterne-eteinte');
    verifier(await lire(() => window.jeu.session.partie.etat.simulation.demeures.lanternes.some((x) => x.quand === 'eteinte')) && noire[0] < allumee[0] - 12, `éteinte, elle n’éclaire plus sa pièce (${allumee} puis ${noire})`);
    await lire(() => { const { session: s } = window.jeu; s.toits.clear(); s.changerOutil('regarder'); });

    // Sa place « Lumière » : vide, puis la lanterne posée dans la maison, prise d'un toucher.
    await mettre(jour); await poser();
    await o.t.bouton('Royaume', '.outils');
    await versPage(o, 'Domaine', 'Équipement');
    await toucherCle(o, 'place/joueur/lumiere');
    await photo('05-place-vide');
    const grand = await lire(() => [...document.querySelectorAll('.royaume .places-porte button')].filter((b) => b.offsetParent).map((b) => { const r = b.getBoundingClientRect(); return { h: Math.round(r.height), dehors: r.left < 0 || r.right > innerWidth + 0.5, coupe: [...b.querySelectorAll('b, em')].some((x) => x.scrollWidth > x.clientWidth + 1), dit: b.innerText.replace(/\s+/g, ' ') }; }));
    verifier(grand.length >= 2 && grand.every((b) => b.h >= 44 && !b.dehors && !b.coupe), `les places se lisent et se touchent (${JSON.stringify(grand)})`);
    await toucherCle(o, await lire(() => document.querySelector('.royaume [data-cle^="prendre/joueur/"]').dataset.cle));
    await photo('06-place-prise');
    verifier(await lire(() => { const { simulation: s, meubles } = window.jeu.session.partie.etat; const { lumiere: id } = s.personnes.find((p) => p.statut === 'joueur'); return !!id && s.ranges.some((r) => r.id === id) && !meubles.some((m) => m.id === id); }), 'un toucher la range et la lui met');
    // Ses bougies : sur lui et en réserve, la même chose dans la fiche d'Aubin ; tout se lit en entier.
    const tuiles = async (nom) => {
      await lire(() => document.querySelector('.royaume .detail-porte').scrollIntoView({ block: 'center' })); await attendre(250); await photo(nom);
      return lire(() => [...document.querySelectorAll('.royaume .detail-porte .case-std')].map((b) => ({ dit: b.innerText.replace(/\s+/g, ' ').trim(), mal: b.classList.contains('mal-r'), coupe: b.getBoundingClientRect().right > innerWidth + 0.5 || [...b.querySelectorAll('b, em')].some((x) => x.scrollWidth > x.clientWidth + 1) })));
    };
    // La page ne se relit qu'une fois par seconde : on attend le nombre voulu, pas un délai.
    const jusquAuNombre = (cle, n) => page.waitForFunction(([c, v]) => document.querySelector(`.royaume [data-cle="${c}"]`)?.innerText.trim().startsWith(v), [cle, String(n)], { timeout: 8000 }).catch(() => remarques.add(`La tuile ${cle} ne dit jamais ${n} (${vue} ${l})`));
    const voitLesBougies = (x, sur, ou) => verifier(!x.some((b) => b.coupe) && x.some((b) => b.dit === `${sur[0]} ${ou}`) && x.some((b) => b.dit === `${sur[1]} Bougies` && b.mal === !sur[1]), `ses bougies se lisent (${JSON.stringify(x)})`);
    await mettre(lampes.pleines); await jusquAuNombre('bougies/joueur', 12);
    voitLesBougies(await tuiles('15-bougies'), [3, 12], 'Sur toi');
    await toucherCle(o, 'bougies/joueur');
    verifier(/tas à terre.*8 bougies.*tas à terre.*4 bougies.*marchand.*moule à chandelles/s.test(await lire(() => document.querySelector('.royaume .detail-porte').innerText)), 'la tuile Bougies dit où elles sont et comment en avoir');
    await tuiles('16-bougies-ou');
    await mettre(lampes.vides); await jusquAuNombre('bougies/joueur', 0);
    voitLesBougies(await tuiles('17-bougies-vide'), [0, 0], 'Sur toi');
    await mettre(lampes.pleines); await jusquAuNombre('bougies/joueur', 12);
    await versPage(o, 'Gens', 'Mes gens');
    await toucherCle(o, `gens-fiche/${lampes.aubin}`); await toucherCle(o, `equipement/${lampes.aubin}`); await toucherCle(o, `place/${lampes.aubin}/lumiere`); await jusquAuNombre(`bougies/${lampes.aubin}`, 12);
    voitLesBougies(await tuiles('18-bougies-aubin'), [3, 12], 'Sur lui');
    await page.keyboard.press('Escape'); await attendre(300);
    if (await page.locator('.royaume').isVisible()) { await page.keyboard.press('Escape'); await attendre(300); }

    const cave = async (quoi, n, nom) => { await mettre(caves[quoi].e, n, caves[quoi].vue, [d.maison]); await poser(); await photo(nom); return clartes([d.gauche, ici(-1.1, 1.2), ici(-3.5, -1.2), d.droite, ici(4.7, 0.3), ici(0.9, 0.1)].map((q) => ({ x: q.x + (q === d.gauche ? 0.75 : 0), y: q.y }))); };
    const rien = await cave('rien', -1, '07-sous-sol-rien');
    const torche = await cave('torche', -1, '08-sous-sol-torche');
    const simple = await cave('simple', -1, '09-sous-sol-lanterne');
    const superbe = await cave('superbe', -1, '10-sous-sol-superbe');
    const ouverte = await cave('ouverte', -1, '11-sous-sol-porte');
    const posees = await cave('posees', -1, '12-sous-sol-posees');
    const fond = await cave('fond', -2, '13-deuxieme');
    const dit = JSON.stringify({ rien, torche, simple, superbe, ouverte, posees, fond });
    if (process.env.ESSAI_MESURES) console.log(vue, l, dit);
    verifier(rien.slice(1, 5).every((x) => x < 25) && rien[0] > rien[4], `sans lumière, on voit à peine ses pieds (${dit})`);
    verifier(torche[0] > 60 && torche[3] < 25, `la torche éclaire sa pièce, pas l’autre (${dit})`);
    verifier(superbe[2] > simple[2] + 5, `la superbe éclaire plus loin que la simple (${dit})`);
    verifier(ouverte[5] > superbe[5] + 25, `par la porte ouverte (${dit})`);
    verifier(posees[1] > 40 && posees[3] > 40, `des lanternes posées éclairent leurs pièces (${dit})`);
    verifier(fond[4] <= 2 && fond[3] <= 4, `au deuxième, hors de la lumière, c’est tout noir (${dit})`);
  }
  await o.contexte.close();
  console.log(`La lumière s’arrête aux murs, et le sous-sol est noir (${vue}).`);
}

const SPECIALES = ['meublesneufs', 'reservespleines', 'noir', 'vendreterre', 'montures', 'espace', 'rebatir', 'barreordi', 'equipement', 'productions', 'vin', 'touches', 'vitesse', 'champsdujour', 'fichemoi', 'defilantes', 'doigtleve', 'cartes', 'collets', 'mafamille', 'installer', 'impots', 'marche', 'prets', 'ordinateur', 'tailles', 'emporter', 'familles', 'carte', 'village', 'dispositions', 'murs', 'pendant', 'glisser', 'sols', 'personnage', 'recolte', 'chantier', 'ouvertures', 'longe', 'champ', 'lettre', 'gens', 'commerce', 'elevage', 'troupeaux', 'meteo', 'chasse', 'ateliers', 'atelier', 'reserve', 'secours', 'caravane', 'apparence', 'cultures', 'entretien', 'terre', 'chercher', 'batir', 'soif', 'rangs', 'alertes', 'etages', 'foyer', 'entrepots', 'lieux'];
let echec = null;
try {
  for (const vue of SPECIALES.includes(options.vue) ? [] : options.vue ? [options.vue] : ['portrait', 'paysage']) {
    if (!('mesure' in options)) {
      await partie(vue);
      await menus(vue);
      await decisions(vue);
      if (vue === 'portrait') {
        await emporter();
      }
      if (vue === 'paysage') await petitsEcrans();
    }
  }
  if (!options.vue || options.vue === 'ordinateur') {
    await ordinateur(1366, 768, true);
    await ordinateur(1920, 1080, false);
  }
  if (!options.vue || options.vue === 'village') for (const v of ['portrait', 'paysage']) await village(v);
  if (!options.vue || options.vue === 'dispositions') await dispositions();
  if (!options.vue || options.vue === 'glisser') await glisserTiroir();
  if (!options.vue || options.vue === 'murs') for (const v of options.ecran ? [options.ecran] : ['portrait', 'paysage', 'ordinateur']) await murs(v);
  if (!options.vue || options.vue === 'sols') for (const v of options.ecran ? [options.ecran] : ['portrait', 'paysage', 'ordinateur']) await sols(v);
  if (!options.vue || options.vue === 'personnage') for (const v of options.ecran ? [options.ecran] : ['portrait', 'paysage', 'ordinateur']) { await debutant(v); await personnage(v); }
  if (!options.vue || options.vue === 'recolte') for (const v of options.ecran ? [options.ecran] : ['portrait', 'paysage', 'ordinateur']) await recolte(v);
  for (const [nom, jouer] of [['noir', noir], ['meublesneufs', meublesNeufs], ['equipement', equipement], ['productions', productions], ['vin', vinAuChoix], ['reservespleines', reservesPleines], ['mafamille', maFamille], ['pendant', pendant], ['barreordi', barreOrdi], ['touches', touchesOrdi], ['vitesse', vitesseTenue], ['champsdujour', champsDuJour], ['fichemoi', ficheMoi], ['defilantes', defilantes], ['doigtleve', doigtLeve], ['installer', installer], ['vendreterre', vendreTerre], ['impots', impots], ['marche', marche], ['prets', prets], ['chantier', chantier], ['ouvertures', ouvertures], ['longe', longe], ['champ', champ], ['lettre', lettre], ['secours', secours], ['caravane', caravane], ['apparence', apparence], ['gens', gens], ['commerce', commerce], ['elevage', elevage], ['troupeaux', troupeaux], ['chasse', chasse], ['collets', collets], ['ateliers', ateliers], ['atelier', atelier], ['atelier', gabarit], ['atelier', montures], ['reserve', reserve], ['cultures', cultures], ['entretien', entretien], ['terre', terre], ['chercher', chercher], ['batir', batir], ['rebatir', rebatir], ['soif', soif], ['rangs', rangs], ['alertes', alertes], ['alertes', alertesGraves], ['etages', etages], ['foyer', foyer], ['entrepots', entrepots], ['meteo', meteo], ['lieux', lieux]]) if (!options.vue || options.vue === nom || (options.vue === 'montures' && jouer === montures) || (options.vue === 'chantier' && nom === 'ouvertures')) for (const v of options.ecran ? [options.ecran] : ['portrait', 'paysage', 'ordinateur', ...(nom === 'lieux' ? ['petit'] : [])]) await jouer(v);
  if (!options.vue || options.vue === 'espace') await espace();
  if (!options.vue || options.vue === 'cartes') await cartesGens();
  if (!options.vue || options.vue === 'tailles') await ecranDesTailles();
  if (options.vue === 'tailles') await petitsEcrans();
  if (!options.vue || options.vue === 'carte') for (const v of options.ecran ? [options.ecran] : ['portrait', 'paysage', 'ordinateur']) await pays(v);
  if (!options.vue || options.vue === 'carte') await tresGrandPays();
  if (options.vue === 'emporter') await emporter();
  if (!options.vue || options.vue === 'familles') for (const v of options.ecran ? [options.ecran] : ['portrait', 'paysage', 'ordinateur']) await familles(v);
  if (!SPECIALES.includes(options.vue)) await mesurer();
} catch (e) {
  echec = e;
  await derniere?.screenshot({ path: join(sortie, 'echec.png') }).catch(() => {});
} finally {
  await navigateur.close();
  await serveur.close();
  if (!options.dist) rmSync(dossier, { recursive: true, force: true });
}
for (const r of remarques) console.warn(`Remarque : ${r}`);
if (echec) console.error(echec.stack);
for (const e of new Set(erreurs)) console.error(e);
console.log(echec || erreurs.length ? 'Essai raté.' : `Essai réussi. Captures dans ${sortie}`);
process.exit(echec || erreurs.length ? 1 : 0);
