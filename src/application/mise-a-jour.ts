import './bandeau.css';
import { VERSION, direVersion } from './version';

/**
 * Enregistre le service worker et annonce les nouvelles versions.
 * La page ne se recharge que si le joueur appuie sur « Mettre à jour », après avoir enregistré la partie.
 */

/** Entre deux recherches de nouvelle version, au plus tôt. */
const REPOS_MS = 60_000;
const RONDE_MS = 15 * 60_000;

/** Ni dans un cadre, ni en file://, ni dans une page qui n'est pas le site construit. */
function permis(): boolean {
  try {
    return !!VERSION && 'serviceWorker' in navigator && isSecureContext && /^https?:$/.test(location.protocol) && window.top === window;
  } catch {
    return false;
  }
}

const attendre = (ms: number): Promise<void> => new Promise((ok) => setTimeout(ok, ms));

/** Version portée par un service worker ; vide s'il ne répond pas. */
function versionDe(sw: ServiceWorker): Promise<string> {
  return new Promise((ok) => {
    const canal = new MessageChannel();
    canal.port1.onmessage = (e) => ok(String(e.data));
    setTimeout(ok, 5000, '');
    sw.postMessage('version', [canal.port2]);
  });
}

/**
 * Le jeu range la partie quand la page s'en va (`pagehide`, voir src/modele/GUIDE.md). On lui annonce ce départ
 * un peu à l'avance : l'écriture a le temps de finir. Le vrai `pagehide` du rechargement suivra.
 */
async function enregistrerPartie(): Promise<void> {
  dispatchEvent(new PageTransitionEvent('pagehide'));
  await attendre(500);
}

export async function surveillerMisesAJour(): Promise<void> {
  if (!permis()) return;
  const sw = navigator.serviceWorker;
  let fiche: ServiceWorkerRegistration;
  let bandeau: HTMLElement | null = null;
  let refusee = '';

  const mettreAJour = async (bouton: HTMLButtonElement): Promise<void> => {
    bouton.disabled = true;
    bouton.textContent = 'Un instant…';
    await enregistrerPartie();
    if (fiche.waiting) {
      const change = new Promise<void>((ok) => sw.addEventListener('controllerchange', () => ok(), { once: true }));
      fiche.waiting.postMessage('activer');
      await Promise.race([change, attendre(4000)]);
    }
    location.reload();
  };

  const annoncer = (version: string): void => {
    if (refusee === version) return;
    bandeau?.remove();
    bandeau = document.createElement('div');
    bandeau.className = 'maj-royaume';
    bandeau.setAttribute('role', 'status');
    const texte = document.createElement('p');
    const titre = document.createElement('b');
    titre.textContent = 'Nouvelle version disponible';
    const date = document.createElement('small');
    date.textContent = direVersion(version);
    texte.append(titre, date);
    const tard = document.createElement('button');
    tard.textContent = 'Plus tard';
    tard.addEventListener('click', () => {
      refusee = version;
      bandeau?.remove();
    });
    const oui = document.createElement('button');
    oui.className = 'oui';
    oui.textContent = 'Mettre à jour';
    oui.addEventListener('click', () => void mettreAJour(oui));
    const choix = document.createElement('div');
    choix.append(tard, oui);
    bandeau.append(texte, choix);
    document.body.append(bandeau);
  };

  /** Une version attend. Si c'est déjà celle de la page (reçue du réseau à l'ouverture), elle prend sa place sans bruit. */
  const juger = async (): Promise<void> => {
    const attend = fiche.waiting;
    if (!attend) return;
    const version = await versionDe(attend);
    if (version === VERSION) attend.postMessage('activer');
    else if (version) annoncer(version);
  };

  // Une autre page ouverte a lancé la mise à jour : celle-ci continue, et le joueur choisit quand la recharger.
  sw.addEventListener('controllerchange', async () => {
    const version = sw.controller && !document.querySelector('.maj-royaume .oui:disabled') ? await versionDe(sw.controller) : '';
    if (version && version !== VERSION) annoncer(version);
  });

  try {
    fiche = await sw.register(new URL('./sw.js', document.baseURI), { updateViaCache: 'none' });
  } catch (e) {
    // Rangement refusé, navigation privée : le jeu marche sans.
    console.info('Jeu hors ligne indisponible ici.', e);
    return;
  }
  const suivre = (): void => {
    const neuf = fiche.installing;
    neuf?.addEventListener('statechange', () => {
      if (neuf.state === 'installed') void juger();
    });
  };
  fiche.addEventListener('updatefound', suivre);
  // La recherche a pu commencer dès l'ouverture de la page, avant qu'on écoute.
  suivre();
  void juger();

  let derniere = Date.now();
  const chercher = (): void => {
    if (document.hidden || Date.now() - derniere < REPOS_MS) return;
    derniere = Date.now();
    fiche.update().catch(() => {}); // Hors ligne : on verra plus tard.
  };
  document.addEventListener('visibilitychange', chercher);
  addEventListener('online', chercher);
  setInterval(chercher, RONDE_MS);
}
