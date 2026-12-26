import type { EtatJeu } from '../contrat';
import type { PlanPersonnel } from '../../modele';
import { insecables } from './mode';
import { desserrer, serrer } from './compression';
import { fermerAvec } from './dialogue';
import { bouton, h } from './dom';
import { Partie, carteDeCopie, lireCopie } from './magasin';
import { chargerCarte } from '../moteur';
import { sansLesGens } from './secours';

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

function fenetre(racine: HTMLElement, titre: string, texte: string, champ: HTMLTextAreaElement, boutons: (fermer: () => void, dire: (t: string) => void) => HTMLElement[], ferme: () => void = () => {}): void {
  const mot = h('p', 'mot');
  mot.setAttribute('role', 'status');
  const fermer = (): void => {
    voile.remove();
    fermerAvec(null);
    ferme();
  };
  const boite = h('div', 'dialogue', h('h2', '', titre), h('p', '', texte), champ, mot, h('div', 'choix', ...boutons(fermer, (t) => { mot.textContent = insecables(t); })));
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

export async function copierPartie(racine: HTMLElement, partie: Partie): Promise<void> {
  const champ = h('textarea');
  let texte: string;
  let entiere = true;
  try {
    texte = partie.instantane();
  } catch {
    // Les gens ne s'écrivent plus : on sauve au moins ce qui est bâti.
    entiere = false;
    const nue = new Partie(sansLesGens(partie.etat));
    nue.nom = partie.nom;
    nue.plans = partie.plans;
    texte = nue.instantane();
  }
  champ.value = await serrer(texte);
  champ.readOnly = true;
  fenetre(racine, 'Copier ma partie', entiere ? 'Ce texte contient ton terrain et tes plans. Copie-le et garde-le, dans une note ou un message à toi-même.' : 'Tes gens et leurs réserves sont illisibles : ce texte contient tes constructions et tes plans. Copie-le et garde-le, dans une note ou un message à toi-même.', champ, (fermer, dire) => [
    bouton('', fermer, 'Fermer'),
    bouton('principal', () => void copier(champ).then((ok) => dire(ok ? 'C’est copié. Colle-le dans une note pour le garder.' : 'Le texte est sélectionné : garde le doigt dessus et choisis « Copier ».')), 'Copier'),
  ]);
  champ.select();
}

export interface Copie {
  etat: EtatJeu;
  plans: readonly PlanPersonnel[] | null;
  /** Nom du pays, s'il voyageait avec la partie. */
  nom?: string;
}
/** `recevoir` met la partie lue en place, une fois la fenêtre fermée. `suite` : ce que deviendra la partie d'avant. */
export function reprendrePartie(racine: HTMLElement, suite: string, recevoir: (lu: Copie) => void, renoncer: () => void = () => {}): void {
  const champ = h('textarea');
  champ.placeholder = 'Colle ici le texte copié';
  let occupe = false;
  fenetre(racine, 'Reprendre une partie', 'Colle le texte d’une partie copiée. ' + suite, champ, (fermer, dire) => [
    bouton('', fermer, 'Fermer'),
    bouton('principal', () => void (async () => {
      if (occupe) return;
      if (!champ.value.trim()) return dire('Colle d’abord le texte de ta partie.');
      const clair = await desserrer(champ.value);
      // Relire un pays demande sa carte : un ouvrier la fabrique d'abord, sinon la page se fige plusieurs secondes.
      const pays = clair && carteDeCopie(clair);
      if (pays) {
        dire('Ton pays se déplie…');
        occupe = true;
        await chargerCarte(pays).catch(() => {});
        occupe = false;
        // Fenêtre refermée entre-temps : le joueur a renoncé.
        if (!champ.isConnected) return;
      }
      const lu = clair && lireCopie(clair);
      if (!lu) return dire('Ce texte n’est pas une partie entière. Vérifie que tout a été copié.');
      recevoir(lu);
      fermer();
    })(), 'Reprendre'),
  ], renoncer);
  champ.focus();
}

/** Le menu n'a qu'un bouton pour les deux. */
export function copierOuReprendre(racine: HTMLElement, partie: Partie, suite: string, recevoir: (lu: Copie) => void): void {
  const fermer = (): void => {
    voile.remove();
    fermerAvec(null);
  };
  const vers = (f: () => void) => (): void => {
    fermer();
    f();
  };
  const boite = h('div', 'dialogue', h('h2', '', 'Emporter ma partie'), h('p', '', 'Pour la garder ailleurs, ou la continuer sur un autre appareil.'),
    h('div', 'choix colonne', bouton('principal', vers(() => void copierPartie(racine, partie)), 'Copier ma partie'), bouton('', vers(() => reprendrePartie(racine, suite, recevoir)), 'Reprendre une partie copiée'), bouton('', fermer, 'Fermer')));
  boite.setAttribute('role', 'dialog');
  boite.setAttribute('aria-label', 'Emporter ma partie');
  const voile = h('div', 'voile', boite);
  voile.addEventListener('click', (e) => e.target === voile && fermer());
  racine.append(voile);
  fermerAvec(fermer);
}
