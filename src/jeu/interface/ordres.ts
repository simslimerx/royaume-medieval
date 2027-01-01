import { ID_JOUEUR, chancesTemoins, ordonner } from './lectures';
import { creerReglageAccord } from './reglageAccord';
import { bouton, h } from './dom';
import { icone } from './icones';
import { insecables } from './mode';
import type { Session } from './session';

/** Le petit panneau qui guide `Dictee` : ce que l'on attend du doigt, et de quoi finir ou renoncer. */
export function creerOrdres(s: Session): { element: HTMLElement; rafraichir(): void } {
  const texte = h('span', '');
  texte.setAttribute('role', 'status');
  const choisir = bouton('principal', () => s.dictee.valider(), 'Choisir cette zone');
  const peindre = bouton('', () => s.dictee.changerGomme(false), 'Peindre');
  const effacer = bouton('', () => s.dictee.changerGomme(true), 'Effacer');
  const vider = bouton('', () => s.dictee.vider(), 'Tout effacer');
  const prevenir = bouton('principal', () => {
    const { qui } = s.dictee;
    if (qui && s.recolte.appliquer(ordonner(s.partie.etat, ID_JOUEUR, { genre: 'prevenir', personneId: qui }))) s.avis('Ton personnage va le lui dire.');
  }, 'Aller le lui dire');
  const finir = bouton('', () => s.dictee.quitter(), 'C’est tout');
  /** La carte des zones : une petite barre, qui se déroule sur tous les employés. On coche ceux que l'on veut voir ; au départ, personne (demande du créateur). */
  let ouverte = false;
  let vue: unknown[] = [];
  const legende = h('div', 'legende-zones');
  const carre = (couleur: string | null): HTMLElement => { const i = h('i', couleur ? '' : 'tous'); if (couleur) i.style.background = couleur; return i; };
  function peindreLegende(): void {
    const { employes: l, coches } = s.dictee;
    if (vue.length && vue[0] === l && vue[1] === coches && vue[2] === ouverte) return;
    const haut = legende.querySelector('.deroule-zones')?.scrollTop ?? 0;
    vue = [l, coches, ouverte];
    const eux = l.filter((g) => coches.has(g.id));
    const lui = eux.length === 1 ? eux[0] : undefined;
    const dit = !eux.length ? 'Choisir qui voir' : lui?.nom ?? (eux.length === l.length ? `Tous (${l.length})` : `${eux.length} employés`);
    const barre = bouton('barre-zones', () => { ouverte = !ouverte; peindreLegende(); }, carre(lui?.couleur ?? null), h('b', '', dit), icone('retour'));
    barre.setAttribute('aria-expanded', String(ouverte));
    const ligne = (id: string | null, nom: string, couleur: string | null): HTMLElement => {
      const b = bouton('choix-zone', () => { s.dictee.cocher(id); peindreLegende(); }, h('span', 'boite-case'), carre(couleur), h('span', '', nom));
      b.setAttribute('role', 'checkbox');
      b.setAttribute('aria-checked', String(id === null ? eux.length === l.length : coches.has(id)));
      return b;
    };
    legende.replaceChildren(barre, ...(ouverte ? [h('div', 'deroule-zones', ligne(null, 'Tous les employés', null), ...l.map((g) => ligne(g.id, g.nom, g.couleur)))] : []));
    const liste = legende.querySelector('.deroule-zones');
    if (liste) liste.scrollTop = haut;
  }
  /** Une zone personnelle est peinte : à qui est-elle ? */
  const aQui = h('div', 'legende-zones a-qui');
  let quiVus = '';
  function peindreAQui(a: string | undefined): void {
    const l = s.dictee.aQui;
    const cle = `${a}/${l.map((g) => g.id + g.nom).join()}`;
    if (cle === quiVus) return;
    quiVus = cle;
    aQui.replaceChildren(h('div', 'deroule-zones', ...l.map((g) => {
      const b = bouton('choix-zone', () => s.dictee.donnerA(g.id), h('span', '', g.nom));
      if (g.id === a) b.setAttribute('aria-pressed', 'true');
      return b;
    })));
  }
  /** Une zone à louer ou à vendre est peinte : à quel prix ? */
  const prix = creerReglageAccord();
  const element = h('div', 'dictee', texte, legende, aQui, prix.element, peindre, effacer, vider, choisir, prevenir, finir);
  return {
    element,
    rafraichir() {
      const { enCours: e } = s.dictee;
      element.hidden = !e;
      if (!e) return void document.documentElement.removeAttribute('data-carte-zones');
      texte.textContent = insecables(s.dictee.phrase());
      for (const b of [choisir, peindre, effacer, vider]) b.hidden = !s.dictee.zone;
      peindre.setAttribute('aria-pressed', String(!s.dictee.gomme));
      effacer.setAttribute('aria-pressed', String(s.dictee.gomme));
      vider.disabled = effacer.disabled = !s.dictee.cases?.acceptees.length;
      const { terre } = s.dictee;
      choisir.disabled = (e.genre === 'zone' && !e.zone) || (!!terre && terre.id === undefined && !s.dictee.cases?.acceptees.length);
      choisir.textContent = !terre ? 'Choisir cette zone' : terre.prix || !s.dictee.cases?.acceptees.length ? 'Garder' : { commune: 'Garder', personnelle: 'À qui ?', louer: 'Le loyer', vendre: 'Le prix' }[terre.sorte];
      prix.element.hidden = !terre?.prix;
      if (terre?.prix && (terre.sorte === 'louer' || terre.sorte === 'vendre')) { const p = terre.prix; const c = chancesTemoins(terre.sorte, p.valeur, p.conseille); choisir.hidden = choisir.disabled = false; prix.montrer({ nom: terre.sorte === 'louer' ? 'Loyer par an' : 'Prix de vente', valeur: p.valeur, min: 1, max: p.plafond, regler: (n) => s.dictee.fixerPrix(n) }, [{ nom: 'Une famille modeste accepte', part: c.modeste }, { nom: 'Une famille aisée accepte', part: c.aisee }]); }
      aQui.hidden = !terre?.qui;
      if (terre?.qui) peindreAQui(terre.a); else quiVus = '';
      prevenir.hidden = !s.dictee.attend;
      const carte = e.genre === 'carte' && s.dictee.employes.length > 0;
      element.classList.toggle('carte-zones', carte);
      // Peindre se fait sous le pouce : le panneau est en bas, et la carte reste libre au-dessus (demande du créateur).
      element.classList.toggle('peint', e.genre === 'zone' || e.genre === 'terre');
      legende.hidden = !carte;
      texte.hidden = carte;
      document.documentElement.toggleAttribute('data-carte-zones', e.genre === 'carte');
      if (carte) peindreLegende(); else ouverte = false;
      finir.textContent = terre?.qui || terre?.prix ? 'Repeindre' : e.genre === 'zone' || terre ? 'Annuler' : e.genre === 'carte' ? 'Fermer' : 'C’est tout';
    },
  };
}
