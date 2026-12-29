import type { EtatJeu } from '../../contrat';
import type { IdRessource } from '../../../donnees/ressources';
import { bouton, h } from '../dom';
import { cranMoins, cranPlus, direTenues, premierCran } from '../entrepots';
import { icone } from '../icones';
import { type FicheEntrepot, ID_JOUEUR, type LigneEntrepot, type VueEntrepot, garderAujourdhui, lireEntrepot, lireEntrepots, ordonner, reglerEntrepot } from '../lectures';
import type { Outils, Rubrique } from './outils';

/** Royaume, Biens, Réserves : les lieux où l'on range, une pastille chacun ; et l'écran « Quantités à garder » d'un lieu. Rien n'est décidé ici : tout vient de `src/simulation/entrepots.ts`. */

export interface RubriqueEntrepots extends Rubrique {
  /** Un lieu est ouvert : son écran prend la place de la page. */
  readonly ouverte: boolean;
  /** La section de la page Réserves ; null : on n'a encore rien où ranger. */
  section(): HTMLElement | null;
}
export function creerEntrepots(o: Outils): RubriqueEntrepots {
  const { nombre } = o;
  let lieux: readonly VueEntrepot[] = [];
  let fiche: FicheEntrepot | null = null;
  let cle: string | null = null;
  let [tous, ajouter] = [false, false];
  const ouvrirLieu = (c: string | null): void => { [cle, ajouter] = [c, false]; fiche = c && dernier ? lireEntrepot(dernier, c) : null; o.peindre(); };
  let dernier: EtatJeu | null = null;
  const bout = (id: string, classe: string, texte: string, faire: () => void, inactif = false): HTMLButtonElement => {
    const b = bouton(classe, faire, texte);
    b.dataset.cle = `entrepot/${id}`;
    b.disabled = inactif;
    return b;
  };

  // ── Dans la page Réserves
  const pastille = (l: VueEntrepot): HTMLElement => {
    const b = bouton('ligne-r lieu-r', () => ouvrirLieu(l.cle), icone(l.maisonId === undefined ? 'reserve' : 'maison'), h('span', 'texte-r', h('b', '', l.nom), h('span', 'doux', direTenues(l))), h('span', `etat-r ${!l.reglees ? '' : l.tenues === l.reglees ? 'bien' : 'gene'}`, l.reglees ? `${l.tenues}/${l.reglees}` : 'Régler'), icone('retour'));
    b.dataset.cle = `entrepot/${l.cle}`;
    b.setAttribute('aria-label', `${l.nom} : ${direTenues(l)}. Quantités à garder`);
    return b;
  };
  function section(): HTMLElement | null {
    if (!lieux.length) return null;
    const regles = lieux.filter((l) => l.reglees);
    const autres = lieux.filter((l) => !l.reglees);
    const plie = regles.length > 0 && autres.length > 0;
    return o.section('Quantités à garder', o.cadre('lieux-r', [...regles, ...(plie && !tous ? [] : autres)].map(pastille)),
      plie ? bout('tous', 'lien-r', tous ? 'Montrer seulement ce qui est réglé' : `Régler un autre lieu (${autres.length})`, () => { tous = !tous; o.peindre(); }) : null);
  }

  // ── Un lieu
  /** La barre va jusqu'à la place qu'il y a ; le repère est la quantité voulue. */
  function barre(l: LigneEntrepot): HTMLElement {
    const max = Math.max(1, l.auPlus, l.quantite, l.garder);
    const [plein, repere] = [h('i', ''), h('em', '')];
    plein.style.width = `${Math.min(100, (l.quantite / max) * 100)}%`;
    repere.style.left = `${Math.min(100, (l.garder / max) * 100)}%`;
    return h('span', `jauge-r garder-r${l.tenue ? '' : ' gene'}`, plein, repere);
  }
  const regler = (l: FicheEntrepot, r: IdRessource, n: number): void => void o.agir((e) => reglerEntrepot(e, l.cle, r, n));
  function ligne(f: FicheEntrepot, l: LigneEntrepot): HTMLElement {
    const max = Math.max(l.auPlus, l.garder);
    const pas = (n: number, signe: string, dit: string): HTMLButtonElement => { const b = bout(`${dit}/${l.ressource}`, '', signe, () => regler(f, l.ressource, n), n === l.garder); b.setAttribute('aria-label', `${l.nom} : ${dit}`); return b; };
    const champ = h('input');
    Object.assign(champ, { type: 'text', inputMode: 'numeric', value: String(l.garder), autocomplete: 'off' });
    champ.dataset.cle = `entrepot/champ/${l.ressource}`;
    champ.setAttribute('aria-label', `${l.nom} à garder`);
    champ.addEventListener('focus', () => champ.select());
    champ.addEventListener('change', () => { const n = parseInt(champ.value, 10); if (Number.isFinite(n)) regler(f, l.ressource, Math.max(0, n)); else champ.value = String(l.garder); });
    champ.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') champ.blur(); });
    const curseur = h('input', 'curseur-r');
    Object.assign(curseur, { type: 'range', min: '0', max: String(max), step: '1', value: String(l.garder) });
    curseur.dataset.cle = `entrepot/curseur/${l.ressource}`;
    curseur.setAttribute('aria-label', `${l.nom} à garder, de 0 à ${max}`);
    curseur.addEventListener('input', () => { champ.value = curseur.value; });
    curseur.addEventListener('change', () => regler(f, l.ressource, Number(curseur.value)));
    return h('article', 'quantite-r', h('div', 'ligne-r', o.dessinRes('entrepot', l.ressource), h('div', 'texte-r', h('p', '', h('b', '', l.nom), h('span', 'doux', `${nombre(Math.floor(l.quantite + 1e-6))} sur ${nombre(l.garder)} à garder`)), barre(l))),
      o.peutAgir ? h('div', 'reglage-r', h('div', 'compteur-r large-r', pas(cranMoins(l.garder), '−', 'moins'), champ, pas(cranPlus(l.garder, max), '+', 'plus')), curseur) : null,
      l.phrase ? h('p', `raison-r ${l.enRoute || l.attente ? 'doux' : 'manque-r'}`, l.phrase) : null);
  }
  function ajout(f: FicheEntrepot): HTMLElement | null {
    if (!o.peutAgir || !f.autres.length) return null;
    // Rien de réglé : ce qui est déjà là d'abord, et le reste à déplier.
    const la = f.lignes.length ? [] : f.autres.filter((a) => a.quantite >= 1);
    const ouvert = ajouter || (!f.lignes.length && !la.length);
    const montres = ouvert ? f.autres : la;
    const b = bout('ajouter', 'lien-r', ajouter ? 'Replier' : f.lignes.length ? 'Ajouter une ressource' : 'Toutes les ressources', () => { ajouter = !ajouter; o.peindre(); });
    b.setAttribute('aria-expanded', String(ouvert));
    const puce = (a: FicheEntrepot['autres'][number]): HTMLElement => {
      const p = bouton('puce-r ajout-r', () => { ajouter = false; regler(f, a.ressource, premierCran(a.quantite, a.auPlus)); }, o.dessinRes('ajout', a.ressource), h('span', '', a.nom, a.quantite >= 1 ? h('small', '', nombre(Math.floor(a.quantite))) : null));
      p.dataset.cle = `entrepot/plus/${a.ressource}`;
      p.disabled = a.auPlus < 1;
      p.setAttribute('aria-label', a.auPlus < 1 ? `${a.nom} : plus de place à promettre` : `Garder : ${a.nom}`);
      return p;
    };
    return h('section', '', f.lignes.length ? b : h('h3', '', 'Que veux-tu garder ici ?'), montres.length ? h('div', 'puces-r', ...montres.map(puce)) : null, f.lignes.length || !la.length ? null : b);
  }
  function ecran(f: FicheEntrepot): HTMLElement {
    const retour = bouton('retour-r', () => ouvrirLieu(null), icone('retour'), h('span', '', 'Réserves'));
    retour.dataset.cle = 'retour-reserves';
    const pris = h('i', '');
    pris.style.width = `${Math.min(100, (f.occupe / Math.max(1, f.capacite)) * 100)}%`;
    const manque = f.reglees > f.tenues;
    return h('div', 'une-r ecran-r entrepot-r', retour, h('div', 'titre-r', h('h2', '', `${f.nom} : quantités à garder`), o.voir(`entrepot/${f.cle}`, f.nom, f)),
      h('p', 'doux', `Place prise : ${nombre(Math.floor(f.occupe))} sur ${nombre(f.capacite)}${f.reglees ? `. ${direTenues(f)}` : ''}.`), h('span', `jauge-r${f.occupe >= f.capacite ? ' plein-r' : ''}`, pris),
      f.lignes.length ? h('div', 'cadre-r', ...f.lignes.map((l) => ligne(f, l))) : null,
      ajout(f),
      o.peutAgir ? h('div', 'actions-r', f.id !== undefined && manque ? bout('remplir', 'principal', 'Le remplir maintenant', () => void o.agir((e) => ordonner(e, ID_JOUEUR, { genre: 'remplir', entrepotId: f.id! }), 'Ton personnage s’en charge.')) : null,
        f.occupe >= 1 ? bout('aujourdhui', 'plat-r', 'Garder ce qu’il y a aujourd’hui', () => void o.agir((e) => garderAujourdhui(e, f.cle), 'C’est noté : ces quantités seront regarnies.')) : null) : null,
      h('p', 'doux note-r', 'Un transporteur regarnit jusque-là ; sans lui, tes gens le font quand ils n’ont rien d’autre à faire. Tes chantiers, tes ateliers et tes repas peuvent quand même y prendre.'));
  }
  return {
    get ouverte() { return cle !== null && fiche !== null; },
    section,
    lire(etat) {
      dernier = etat;
      lieux = lireEntrepots(etat);
      fiche = cle === null ? null : lireEntrepot(etat, cle);
      // Le bâtiment n'est plus là : on revient à la page.
      if (!fiche) cle = null;
      const ronde = (q: number): number => Math.floor(q + 1e-6);
      return [lieux.map((l) => [l.cle, l.nom, l.reglees, l.tenues]), fiche && { ...fiche, occupe: ronde(fiche.occupe), lignes: fiche.lignes.map((l) => ({ ...l, quantite: ronde(l.quantite) })), autres: fiche.autres.map((l) => ({ ...l, quantite: ronde(l.quantite) })) }];
    },
    corps: () => (fiche ? ecran(fiche) : h('div')),
    reculer() {
      if (!this.ouverte) return false;
      ouvrirLieu(null);
      return true;
    },
    ouvrir(sujet) { cle = sujet?.ecran === 'entrepot' ? sujet.id : null; [tous, ajouter] = [false, false]; },
  };
}
