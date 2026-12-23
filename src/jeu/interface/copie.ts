import { fermerAvec } from './dialogue';
import { bouton, h } from './dom';
import { type Partie, lireCopie } from './magasin';

/** Emporter sa partie sans fichier : un texte à copier, puis à recoller. Tout reste dans la page. */

/** Copie si le navigateur le permet ; sinon le texte reste sélectionné, prêt pour le menu du téléphone. */
async function copier(champ: HTMLTextAreaElement): Promise<boolean> {
  champ.focus();
  champ.select();
  try {
    await navigator.clipboard.writeText(champ.value);
    return true;
  } catch {
    // Souvent refusé dans un cadre isolé : on tente l'ancienne façon.
  }
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  }
}

function fenetre(racine: HTMLElement, titre: string, texte: string, champ: HTMLTextAreaElement, boutons: (fermer: () => void, dire: (t: string) => void) => HTMLElement[]): void {
  const mot = h('p', 'mot');
  mot.setAttribute('role', 'status');
  const fermer = (): void => {
    voile.remove();
    fermerAvec(null);
  };
  const boite = h('div', 'dialogue', h('h2', '', titre), h('p', '', texte), champ, mot, h('div', 'choix', ...boutons(fermer, (t) => { mot.textContent = t; })));
  boite.setAttribute('role', 'dialog');
  boite.setAttribute('aria-label', titre);
  champ.setAttribute('aria-label', titre);
  Object.assign(champ, { rows: 4, spellcheck: false });
  champ.addEventListener('keydown', (e) => e.key === 'Escape' && fermer());
  const voile = h('div', 'voile', boite);
  voile.addEventListener('click', (e) => e.target === voile && fermer());
  racine.append(voile);
  fermerAvec(fermer);
}

export function copierPartie(racine: HTMLElement, partie: Partie): void {
  const champ = h('textarea');
  champ.value = partie.instantane();
  champ.readOnly = true;
  fenetre(racine, 'Copier ma partie', 'Ce texte contient ton terrain et tes plans. Copie-le et garde-le, dans une note ou un message à toi-même.', champ, (fermer, dire) => [
    bouton('', fermer, 'Fermer'),
    bouton('principal', () => void copier(champ).then((ok) => dire(ok ? 'C’est copié. Colle-le dans une note pour le garder.' : 'Le texte est sélectionné : garde le doigt dessus et choisis « Copier ».')), 'Copier'),
  ]);
  champ.select();
}

export function reprendrePartie(racine: HTMLElement, partie: Partie, fait: () => void): void {
  const champ = h('textarea');
  champ.placeholder = 'Colle ici le texte copié';
  fenetre(racine, 'Reprendre une partie', 'Colle le texte d’une partie copiée. Elle remplacera ce terrain ; Annuler le fera revenir.', champ, (fermer, dire) => [
    bouton('', fermer, 'Fermer'),
    bouton('principal', () => {
      if (!champ.value.trim()) return dire('Colle d’abord le texte de ta partie.');
      const lu = lireCopie(champ.value);
      if (!lu) return dire('Ce texte n’est pas une partie entière. Vérifie que tout a été copié.');
      partie.reprendreCopie(lu);
      fermer();
      fait();
    }, 'Reprendre'),
  ]);
  champ.focus();
}

/** Le menu n'a qu'un bouton pour les deux. */
export function copierOuReprendre(racine: HTMLElement, partie: Partie, fait: () => void): void {
  const fermer = (): void => {
    voile.remove();
    fermerAvec(null);
  };
  const vers = (f: () => void) => (): void => {
    fermer();
    f();
  };
  const boite = h('div', 'dialogue', h('h2', '', 'Emporter ma partie'), h('p', '', 'Pour la garder ailleurs, ou la continuer sur un autre appareil.'),
    h('div', 'choix colonne', bouton('principal', vers(() => copierPartie(racine, partie)), 'Copier ma partie'), bouton('', vers(() => reprendrePartie(racine, partie, fait)), 'Reprendre une partie copiée'), bouton('', fermer, 'Fermer')));
  boite.setAttribute('role', 'dialog');
  boite.setAttribute('aria-label', 'Emporter ma partie');
  const voile = h('div', 'voile', boite);
  voile.addEventListener('click', (e) => e.target === voile && fermer());
  racine.append(voile);
  fermerAvec(fermer);
}
