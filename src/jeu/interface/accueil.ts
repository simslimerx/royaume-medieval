import { ESSAIS } from './ajouts';
import { COTE_CARTE, type TailleCarte } from '../../carte/contrat';
import { type CollectionPays, type FichePays, PAYS_MAX } from '../../modele';
import type { EtatJeu } from '../contrat';
import { texteDate } from './barre';
import { demander } from './dialogue';
import { bouton, h, presser } from './dom';
import { type NomIcone, icone } from './icones';
import { texteSurface } from './outils/pinceau';
import { depiler, empiler } from './retour';

/** L'écran de départ : reprendre un pays, en créer un, dessiner en Atelier, ou coller une partie. */

export type Depart =
  | { quoi: 'atelier' }
  | { quoi: 'pays'; id: string }
  | { quoi: 'nouveau'; taille: TailleCarte; graine: number; nom: string }
  | { quoi: 'village' }
  | { quoi: 'copie' };

export interface Gardees {
  /** « abimee » : il y a une partie, mais elle demande une réponse du joueur. */
  atelier: EtatJeu | 'abimee' | null;
  /** Ce qu'il faut dire au joueur en arrivant (stockage refusé, pays retrouvé…). */
  avis?: string;
}

const NOMS: Record<TailleCarte, string> = { petite: 'Petit pays', moyenne: 'Pays moyen', grande: 'Grand pays', immense: 'Très grand pays' };
const cote = (t: TailleCarte): string => `${COTE_CARTE[t].toLocaleString('fr-FR').replace(/\u202f/g, '\u00a0')} m de côté`;
const PHRASES: Record<TailleCarte, string> = {
  petite: 'Un coin de campagne, vite exploré.',
  moyenne: 'De la place pour un beau domaine, et des lieux à découvrir.',
  grande: 'Un vaste pays à explorer. Il demande quelques secondes de plus à créer.',
  immense: 'Pour téléphone récent. Tout y est loin : prévois routes et montures. Sa création est un peu plus longue.',
};
/** Longueur d'un nom de pays, en caractères. */
export const NOM_MAX = 30;
const PLEIN = `Tu as ${PAYS_MAX} pays, le plus possible : supprimes-en un pour en ajouter.`;

const entree = (classe: string, ic: NomIcone, titre: string, sous: string, faire: () => void, marque?: string): HTMLButtonElement =>
  bouton(`entree ${classe}`, faire, icone(ic), h('span', '', h('b', '', titre, marque ? h('em', '', marque) : null), h('span', 'sous', sous)));

const direAtelier = (e: EtatJeu): string => {
  const n = e.maisons.length;
  return n ? `Reprendre ton terrain, avec ${n > 1 ? `ses ${n} maisons` : 'sa maison'}.` : 'Reprendre ton terrain.';
};
const direPays = (f: FichePays): string =>
  `${texteDate(f)} · ${texteSurface(f.surface)}${f.maisons ? ` · ${f.maisons} maison${f.maisons > 1 ? 's' : ''}` : ''}`;

export interface OptionsAccueil {
  pays: Pick<CollectionPays, 'lister' | 'renommer' | 'dupliquer' | 'supprimer'>;
  /** Relit la liste : une autre fenêtre a pu la changer. */
  relire(): Promise<void>;
  /** Arrive un peu plus tard : l'écran n'attend pas la lecture. */
  gardees: Promise<Gardees>;
  graine(): number;
  /** Ce que ce pays n'a pas : « Sans calcaire ». Null : pas encore lu ; `lire` le lit alors, hors de la page. */
  manques?: { mot(f: FichePays): string | null; lire(f: FichePays): Promise<void> };
  /** Phrase à montrer tout de suite, venue de la partie qu'on vient de quitter. */
  avis?: string;
}

/** Montre l'écran, et rend ce que le joueur a choisi. Renommer, copier et supprimer se font ici, sans le quitter. */
export function montrerAccueil(racine: HTMLElement, o: OptionsAccueil): Promise<Depart> {
  return new Promise((repondre) => {
    const contenu = h('div', 'contenu');
    const retour = bouton('retour', () => accueil(), icone('retour'), h('span', '', 'Retour'));
    const titre = h('h1', '', 'Royaume médiéval');
    const avis = h('p', 'avis-accueil');
    avis.setAttribute('role', 'status');
    const element = h('div', 'plein accueil', h('header', '', retour, titre), avis, contenu);
    let lues: Gardees | null = null;
    const dire = (texte = ''): void => {
      avis.textContent = texte;
      avis.hidden = !texte;
    };
    dire(o.avis);
    /** Le retour du téléphone ramène du choix de la taille à la liste. */
    const couche = { reculer: () => { accueil(); return true; } };
    const auRetour = async (): Promise<void> => {
      if (document.hidden || !lues) return;
      const avant = JSON.stringify(o.pays.lister());
      await o.relire();
      // Rien n'a bougé : on ne refait pas les boutons, l'un d'eux est peut-être sous le doigt.
      if (element.isConnected && retour.hidden && JSON.stringify(o.pays.lister()) !== avant) accueil();
    };
    /** Les pays dont on ne sait pas encore ce qui leur manque, un à la fois, du plus récent au plus ancien ; la place du mot est déjà là : rien ne bouge sous le doigt. */
    const lireManques = async (): Promise<void> => {
      for (const f of o.pays.lister()) {
        if (!o.manques || !element.isConnected) return;
        if (o.manques.mot(f) !== null) continue;
        await o.manques.lire(f).catch(() => {});
        const la = contenu.querySelector<HTMLElement>(`[data-manque="${CSS.escape(f.id)}"]`);
        const mot = o.manques.mot(f);
        if (la && mot) la.textContent = mot;
      }
    };
    const coupure = new AbortController();
    addEventListener('focus', () => void auRetour(), { signal: coupure.signal });
    document.addEventListener('visibilitychange', () => void auRetour(), { signal: coupure.signal });
    const choisir = (d: Depart): void => {
      coupure.abort();
      depiler(couche);
      element.remove();
      repondre(d);
    };

    const creation = (): void => {
      if (o.pays.lister().length >= PAYS_MAX) return dire(PLEIN);
      dire();
      retour.hidden = false;
      titre.textContent = 'Nouveau pays';
      empiler(couche);
      let taille: TailleCarte = 'moyenne';
      // Le nom appartient au joueur : rien n'est proposé, et rien ne se crée sans lui.
      const champ = h('input');
      Object.assign(champ, { type: 'text', maxLength: NOM_MAX, autocomplete: 'off', enterKeyHint: 'done', id: 'nom-pays', placeholder: 'Écris son nom' });
      const nom = (): string => champ.value.trim();
      const creer = bouton('principal creer', () => { if (nom()) choisir({ quoi: 'nouveau', taille, graine: o.graine(), nom: nom() }); }, 'Créer ce pays');
      const suivre = (): void => { creer.disabled = !nom(); };
      champ.addEventListener('input', suivre);
      champ.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' || e.isComposing) return;
        e.preventDefault();
        // Au doigt, « Terminé » range seulement le clavier : il cachait le choix de la taille.
        if (matchMedia('(pointer: coarse)').matches) champ.blur();
        else creer.click();
      });
      suivre();
      const tailles = ['petite', 'moyenne', 'grande', 'immense'] as const;
      const cartes = tailles.map((t) => entree('taille', 'mini', NOMS[t], `${cote(t)}. ${PHRASES[t]}`, () => {
        taille = t;
        marquer();
      }, t === 'moyenne' ? 'Conseillé' : undefined));
      const marquer = (): void => cartes.forEach((c, i) => presser(c, tailles[i] === taille));
      marquer();
      contenu.replaceChildren(h('div', 'entrees', h('label', 'nom-pays', h('span', '', 'Quel nom pour ce pays ?'), champ), h('p', 'mot', 'Sa taille ? Tu commences partout avec un terrain de 40\u00a0m sur\u00a040.'), ...cartes, creer,
        ESSAIS && entree('discrete', 'mesure', 'Pays d’essai avec un village', 'Quinze bâtiments meublés, pour voir si le jeu est fluide sur ton appareil.', () => choisir({ quoi: 'village' }))));
      contenu.scrollTo(0, 0);
      champ.focus({ preventScroll: true });
    };

    /** Ce qu'on peut faire d'un pays sans l'ouvrir. */
    const gerer = async (f: FichePays): Promise<void> => {
      dire();
      const quoi = await demander(racine, f.nom, `${NOMS[f.taille]}. ${direPays(f)}.`, [
        { texte: 'Renommer', valeur: 'renommer' }, { texte: 'Faire une copie', valeur: 'copier' }, { texte: 'Supprimer', valeur: 'supprimer', danger: true }, { texte: 'Fermer', valeur: '' },
      ], { colonne: true });
      if (quoi === 'renommer') {
        const nom = await demander(racine, 'Renommer ce pays', 'Quel nouveau nom ?', [{ texte: 'Annuler', valeur: '' }, { texte: 'Renommer', valeur: 'oui', principal: true }], { saisie: f.nom, longueur: NOM_MAX });
        if (nom === null) return;
        const r = await o.pays.renommer(f.id, nom);
        if (!r.ok) dire(r.raison);
      } else if (quoi === 'copier') {
        const r = await o.pays.dupliquer(f.id);
        dire(r.ok ? (r.avis ?? `« ${r.fiche.nom} » est dans ta liste.`) : r.raison);
      } else if (quoi === 'supprimer') {
        const sur = await demander(racine, `Supprimer « ${f.nom} » ?`, 'Ce pays et tout ce que tu y as bâti disparaîtront pour de bon. Tes plans gardés restent.', [{ texte: 'Garder ce pays', valeur: '' }, { texte: 'Supprimer', valeur: 'oui', principal: true }]);
        if (sur !== 'oui') return;
        const r = await o.pays.supprimer(f.id);
        dire(r.ok ? `« ${f.nom} » est supprimé.` : r.raison);
      }
      accueil();
    };

    const accueil = (): void => {
      depiler(couche);
      retour.hidden = true;
      titre.textContent = 'Royaume médiéval';
      const { atelier = null } = lues ?? {};
      const liste = lues ? o.pays.lister() : [];
      const cartes = liste.map((f, i) => {
        const options = bouton('options', () => void gerer(f), icone('plus'));
        options.setAttribute('aria-label', `Renommer, copier ou supprimer ${f.nom}`);
        const carte = h('div', 'pays-garde', entree(i ? '' : 'vive', i ? 'mini' : 'lecture', f.nom, `${NOMS[f.taille]} · ${direPays(f)}`, () => choisir({ quoi: 'pays', id: f.id }), i ? undefined : 'Reprendre'), options);
        const mot = o.manques?.mot(f);
        if (mot !== '' && o.manques) { const m = h('span', 'sous manque-pays', mot ?? '\u00a0'); m.dataset.manque = f.id; carte.firstElementChild!.lastElementChild!.append(m); }
        return carte;
      });
      contenu.replaceChildren(h('div', 'entrees',
        ...cartes,
        entree(lues && !liste.length ? 'vive' : '', 'nouveau', 'Nouveau pays', liste.length ? 'Une autre carte à explorer, à côté des tiens.' : 'Bâtis ton domaine sur une grande carte, et agrandis ton terrain.', creation),
        entree('', 'maison', 'Atelier', atelier === 'abimee' ? 'Cette partie n’a pas pu être lue en entier.' : atelier ? direAtelier(atelier) : 'Dessine une maison tranquillement, sur un petit terrain libre.', () => choisir({ quoi: 'atelier' })),
        entree('discrete', 'dupliquer', 'Reprendre une partie copiée', 'Colle le texte gardé dans une note.', () => choisir({ quoi: 'copie' })),
      ));
    };
    accueil();
    racine.append(element);
    element.dataset.lu = 'non';
    void o.gardees.then((g) => {
      lues = g;
      element.dataset.lu = 'oui';
      if (g.avis && avis.hidden) dire(g.avis);
      if (retour.hidden) accueil();
      setTimeout(() => void lireManques(), 600);
    });
  });
}

/** Écran d'attente ; `faire` peut dire où il en est (0 à 1), et une barre avance alors. */
export async function patienter<T>(racine: HTMLElement, texte: string, faire: (avance: (part: number) => void) => T | Promise<T>): Promise<T> {
  const barre = h('span');
  const piste = h('div', 'avance', barre);
  piste.hidden = true;
  const element = h('div', 'plein patience', h('div', 'boussole'), h('p', '', texte), piste);
  element.setAttribute('role', 'status');
  racine.append(element);
  try {
    await peindre();
    return await faire((part) => {
      piste.hidden = false;
      barre.style.transform = `scaleX(${part})`;
    });
  } finally {
    element.remove();
  }
}
/** Attend que la page se soit peinte ; un onglet caché ne peint pas, on n'y reste pas bloqué. */
export const peindre = (): Promise<void> => new Promise((oui) => {
  const secours = setTimeout(oui, 250);
  requestAnimationFrame(() => requestAnimationFrame(() => {
    clearTimeout(secours);
    setTimeout(oui, 30);
  }));
});
