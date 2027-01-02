import { VERSION, direVersion } from './version';

/** Page d'accueil du site : bouton d'installation et numéro de version. Les liens sont dans index.html. */

interface Invitation extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
declare global {
  interface Window {
    /** Gardée par le petit script de index.html : le navigateur peut l'envoyer avant que ce module soit prêt. */
    invitation?: Invitation | undefined;
  }
}

const un = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const section = un('installation');
const bouton = un<HTMLButtonElement>('installer');
const parMenu = un('par-menu');
const fait = un('installee');

const enApplication = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
section.hidden = !VERSION || enApplication || window.top !== window;

const montrer = (): void => {
  bouton.hidden = !window.invitation;
  parMenu.hidden = !!window.invitation;
};
montrer();
addEventListener('invitation', montrer);
bouton.addEventListener('click', async () => {
  const invitation = window.invitation;
  if (!invitation) return;
  // Une invitation ne sert qu'une fois ; refusée, il reste le menu de Chrome.
  window.invitation = undefined;
  await invitation.prompt();
  await invitation.userChoice;
  montrer();
});
addEventListener('appinstalled', () => {
  for (const e of section.children) (e as HTMLElement).hidden = e !== fait;
});

un('version').textContent = VERSION ? `Version du ${direVersion(VERSION)}` : 'Version de travail';
