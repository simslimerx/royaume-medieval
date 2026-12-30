import type { EtatJeu } from '../../contrat';
import { type IdRessource, RESSOURCES } from '../../../donnees/ressources';
import { bouton, h, presser } from '../dom';
import { cranMoins, cranPlus, direLieu, direLigne, direTenues, premierCran } from '../entrepots';
import { icone } from '../icones';
import { insecables } from '../mode';
import { type FicheEntrepot, ID_JOUEUR, type LigneEntrepot, type VueCases, type VueEntrepot, garderAujourdhui, limiterEntrepot, lireCasesDuLieu, lireChoixDeCase, lireEntrepot, lireEntrepots, ordonner, prioriteEntrepot, reglerCase, reglerEntrepot } from '../lectures';
import type { Outils, Rubrique } from './outils';

/** Royaume, Domaine, Réserves : les lieux où l'on range, une pastille chacun ; et l'écran « Quantités à garder » d'un lieu. Rien n'est décidé ici : tout vient de `src/simulation/entrepots.ts`. */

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
  /** Les « au plus » dépliés. */
  let plafonds = new Set<IdRessource>();
  const ouvrirLieu = (c: string | null): void => { [cle, ajouter, plafonds, caseVue] = [c, false, new Set(), null]; relire(); o.peindre(); };
  const relire = (): void => { fiche = cle !== null && dernier ? lireEntrepot(dernier, cle) : null; depots = fiche && dernier ? lireCasesDuLieu(dernier, fiche.cle) : []; choix = depots.length ? lireChoixDeCase(dernier!) : []; };
  let dernier: EtatJeu | null = null;
  /** Les rangements à cases de ce lieu, ce que l'on peut y mettre, et la case que l'on règle. */
  let depots: readonly VueCases[] = [];
  let choix: readonly IdRessource[] = [];
  let caseVue: string | null = null;
  const bout = (id: string, classe: string, texte: string, faire: () => void, inactif = false): HTMLButtonElement => {
    const b = bouton(classe, faire, texte);
    b.dataset.cle = `entrepot/${id}`;
    b.disabled = inactif;
    return b;
  };

  // ── Dans la page Réserves
  const pastille = (l: VueEntrepot): HTMLElement => {
    const b = bouton('ligne-r lieu-r', () => ouvrirLieu(l.cle), icone(l.maisonId === undefined ? 'reserve' : 'maison'), h('span', 'texte-r', h('b', '', l.nom), h('span', 'doux', direLieu(l))), h('span', `etat-r ${!l.reglees ? '' : l.tenues === l.reglees ? 'bien' : 'gene'}`, l.reglees ? `${l.tenues}/${l.reglees}` : 'Régler'), icone('retour'));
    b.dataset.cle = `entrepot/${l.cle}`;
    b.setAttribute('aria-label', `${l.nom} : ${direLieu(l)}. Quantités à garder`);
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
    const max = Math.max(1, l.auPlus, l.quantite, l.garder, l.max ?? 0);
    const plein = h('i', '');
    const repere = (n: number, classe: string): HTMLElement => { const e = h('em', classe); e.style.left = `${Math.min(100, (n / max) * 100)}%`; return e; };
    plein.style.width = `${Math.min(100, (l.quantite / max) * 100)}%`;
    return h('span', `jauge-r garder-r${l.tenue ? '' : ' gene'}`, plein, l.garder ? repere(l.garder, '') : null, l.max !== undefined && l.max !== l.garder ? repere(l.max, 'max-r') : null);
  }
  const regler = (l: FicheEntrepot, r: IdRessource, n: number): void => void o.agir((e) => reglerEntrepot(e, l.cle, r, n));
  const limiter = (f: FicheEntrepot, r: IdRessource, n: number | null): void => void o.agir((e) => limiterEntrepot(e, f.cle, r, n));
  /** « Au plus », replié : la plupart du temps, on n'en a pas besoin. */
  function plafond(f: FicheEntrepot, l: LigneEntrepot): HTMLElement | null {
    const ouvert = plafonds.has(l.ressource);
    if (!o.peutAgir && l.max === undefined) return null;
    const titre = l.max === undefined ? 'Au plus : sans limite' : l.max ? `Au plus : ${nombre(l.max)}` : 'Au plus : rien de cela ici';
    if (!o.peutAgir) return h('p', 'doux raison-r', titre);
    const b = bout(`plafond/${l.ressource}`, 'lien-r plafond-r', titre, () => { if (!plafonds.delete(l.ressource)) plafonds.add(l.ressource); o.peindre(); });
    b.setAttribute('aria-expanded', String(ouvert));
    if (!ouvert) return b;
    const n = l.max ?? l.plafond;
    const pas = (v: number, signe: string, dit: string, inactif: boolean): HTMLButtonElement => { const x = bout(`${dit}/max/${l.ressource}`, '', signe, () => limiter(f, l.ressource, v), inactif); x.setAttribute('aria-label', `${l.nom}, au plus : ${dit}`); return x; };
    const champ = h('input');
    Object.assign(champ, { type: 'text', inputMode: 'numeric', value: l.max === undefined ? '' : String(l.max), placeholder: '∞', autocomplete: 'off' });
    champ.dataset.cle = `entrepot/champ/max/${l.ressource}`;
    champ.setAttribute('aria-label', `${l.nom}, au plus`);
    champ.addEventListener('focus', () => champ.select());
    champ.addEventListener('change', () => { const v = parseInt(champ.value, 10); if (Number.isFinite(v) || !champ.value.trim()) limiter(f, l.ressource, Number.isFinite(v) ? Math.max(0, v) : null); else champ.value = l.max === undefined ? '' : String(l.max); });
    champ.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') champ.blur(); });
    return h('div', '', b, h('div', 'reglage-r', h('div', 'compteur-r large-r', pas(cranMoins(n), '−', 'moins', n <= 0), champ, pas(cranPlus(n, l.plafond), '+', 'plus', l.max === undefined)),
      l.max === undefined ? h('span', 'doux', 'Au-delà, on range ailleurs.') : bout(`sans/${l.ressource}`, 'plat-r', 'Sans limite', () => limiter(f, l.ressource, null))));
  }
  /** Quel lieu passe d'abord, quand tout manque. */
  function priorite(f: FicheEntrepot): HTMLElement | null {
    if (f.id === undefined || !o.peutAgir) return null;
    const s = h('div', 'segments choix-r', ...([[1, 'En dernier'], [2, 'Normal'], [3, 'En premier']] as const).map(([v, texte]) => {
      const b = bout(`priorite/${v}`, '', texte, () => void o.agir((e) => prioriteEntrepot(e, f.cle, v)));
      presser(b, v === f.priorite);
      return b;
    }));
    s.setAttribute('role', 'group');
    s.setAttribute('aria-label', 'Remplir ce lieu');
    return h('div', 'champ-r', h('h3', '', 'Remplir ce lieu'), s);
  }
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
    return h('article', 'quantite-r', h('div', 'ligne-r', o.dessinRes('entrepot', l.ressource), h('div', 'texte-r', h('p', '', h('b', '', l.nom), h('span', 'doux', direLigne(l, nombre))), barre(l))),
      o.peutAgir ? h('div', 'reglage-r', h('div', 'compteur-r large-r', pas(cranMoins(l.garder), '−', 'moins'), champ, pas(cranPlus(l.garder, max), '+', 'plus')), curseur) : null,
      l.phrase ? h('p', `raison-r ${l.enRoute || l.attente ? 'doux' : 'manque-r'}`, insecables(l.phrase)) : null,
      l.fabrique ? h('p', 'raison-r doux', insecables(`Se fabrique ici : ${l.fabrique}.`)) : null,
      plafond(f, l));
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
  /** Quoi va où : une grille par rangement à cases, comme il est dessiné ; toucher une case ouvre le choix. */
  function lesCases(): HTMLElement | null {
    if (!depots.length) return null;
    // Les casiers d'une seule case se montrent ensemble, comme une rangée.
    const groupes = depots.reduce<VueCases[][]>((l, d) => { const avec = d.cases.length === 1 ? l.find((x) => x[0]!.nom === d.nom) : undefined; if (avec) avec.push(d); else l.push([d]); return l; }, []);
    const memes = (d: VueCases): VueCases[] => depots.filter((x) => x.nom === d.nom);
    return h('section', 'cases-r', h('h3', '', depots.some((d) => d.cases.length > 1) || depots.length > 1 ? 'Quoi dans chaque case ?' : 'Quoi dans cette case ?'),
      ...groupes.map((l) => h('div', '', depots.length > 1 ? h('p', 'doux', l.length > 1 ? `${l[0]!.nom} : ${l.length}` : memes(l[0]!).length > 1 ? `${l[0]!.nom} ${memes(l[0]!).indexOf(l[0]!) + 1}` : l[0]!.nom) : null, h('div', 'grille-cases', ...l.flatMap((d) => d.cases.map((c, i) => tuileCase(d, c, i)))), ...l.map(choisir))),
      h('p', 'doux note-r', 'Une case garde une seule sorte. Libre, elle prend la première chose qu’on y apporte, et la garde tant qu’il en reste. Les quantités, plus bas, disent combien en garder en tout : elles ne choisissent pas la case.'));
  }
  function tuileCase(d: VueCases, c: VueCases['cases'][number], i: number): HTMLElement {
    const id = `case/${d.objetId}/${i}`;
    const montre = c.ressource ?? c.choix;
    const n = Math.floor(c.quantite + 1e-6);
    const dit = c.choix ? RESSOURCES[c.choix].nom : 'Libre';
    const b = bout(id, `case-r${c.choix ? ' choisie-r' : ''}${c.ressource ? '' : ' vide-r'}`, '', () => { caseVue = caseVue === id ? null : id; o.peindre(); }, !o.peutAgir);
    b.append(...(montre ? [o.dessinRes(id, montre)] : []), h('span', '', c.ressource || c.choix ? `${nombre(c.ressource && !n ? 1 : n)}/${nombre(d.par)}` : 'Libre'));
    b.setAttribute('aria-label', `Case ${i + 1} : ${dit}, ${n} sur ${d.par}`);
    b.setAttribute('aria-expanded', String(caseVue === id));
    return b;
  }
  function choisir(d: VueCases): HTMLElement | null {
    const i = d.cases.findIndex((_, k) => caseVue === `case/${d.objetId}/${k}`);
    const c = d.cases[i];
    if (!c || !o.peutAgir) return null;
    const prendre = (r: IdRessource | null): void => { caseVue = null; void o.agir((e) => reglerCase(e, d.objetId, i, r)); };
    const puce = (r: IdRessource | null, nom: string): HTMLElement => {
      const p = bouton('puce-r ajout-r', () => prendre(r), ...(r ? [o.dessinRes('case-choix', r)] : [icone('reserve')]), h('span', '', nom));
      p.dataset.cle = `entrepot/case-choix/${r ?? 'libre'}`;
      presser(p, c.choix === r);
      return p;
    };
    return h('div', 'choix-case', h('h4', '', d.cases.length > 1 ? `Case ${i + 1} : que veux-tu y mettre ?` : 'Que veux-tu y mettre ?'), h('div', 'puces-r', puce(null, 'Libre'), ...choix.map((r) => puce(r, RESSOURCES[r].nom))));
  }
  function ecran(f: FicheEntrepot): HTMLElement {
    const retour = bouton('retour-r', () => ouvrirLieu(null), icone('retour'), h('span', '', 'Réserves'));
    retour.dataset.cle = 'retour-reserves';
    const pris = h('i', '');
    pris.style.width = `${Math.min(100, (f.occupe / Math.max(1, f.capacite)) * 100)}%`;
    const manque = f.lignes.some((l) => l.garder - l.quantite >= Math.min(1, l.garder) - 1e-6 && l.garder > 0);
    return h('div', 'une-r ecran-r entrepot-r', retour, h('div', 'titre-r', h('h2', '', depots.length ? `${f.nom} : cases et quantités` : `${f.nom} : quantités à garder`), o.voir(`entrepot/${f.cle}`, f.nom, f)),
      h('p', 'doux', `Place prise : ${nombre(Math.floor(f.occupe))} sur ${nombre(f.capacite)}${f.reglees ? `. ${direTenues(f)}` : ''}.`), h('span', `jauge-r${f.occupe >= f.capacite ? ' plein-r' : ''}`, pris),
      lesCases(),
      depots.length && f.lignes.length ? h('h3', '', 'Combien en garder ?') : null, f.lignes.length ? h('div', 'cadre-r', ...f.lignes.map((l) => ligne(f, l))) : null,
      ajout(f), priorite(f),
      o.peutAgir ? h('div', 'actions-r', f.id !== undefined && manque ? bout('remplir', 'principal', 'Le remplir maintenant', () => void o.agir((e) => ordonner(e, ID_JOUEUR, { genre: 'remplir', entrepotId: f.id! }), 'Ton personnage s’en charge.')) : null,
        f.occupe >= 1 ? bout('aujourdhui', 'plat-r', 'Garder ce qu’il y a aujourd’hui', () => void o.agir((e) => garderAujourdhui(e, f.cle), 'C’est noté : ces quantités seront regarnies.')) : null) : null,
      h('p', 'doux note-r', 'Un transporteur regarnit jusque-là ; sans lui, tes gens le font quand ils n’ont rien d’autre à faire. S’il n’y en a nulle part, tes gens du métier en fabriquent, étape par étape, avec ce que tu as. Tes chantiers, tes ateliers et tes repas peuvent quand même y prendre. « Au plus » : ce qui dépasse s’en va dans un autre rangement.'));
  }
  return {
    get ouverte() { return cle !== null && fiche !== null; },
    section,
    lire(etat) {
      dernier = etat;
      lieux = lireEntrepots(etat);
      relire();
      // Le bâtiment n'est plus là : on revient à la page.
      if (!fiche) cle = null;
      const ronde = (q: number): number => Math.floor(q + 1e-6);
      return [depots.map((d) => [d.objetId, d.cases.map((c) => [c.choix, c.ressource, ronde(c.quantite)])]), choix, lieux.map((l) => [l.cle, l.nom, l.reglees, l.tenues, l.priorite]), fiche && { ...fiche, occupe: ronde(fiche.occupe), lignes: fiche.lignes.map((l) => ({ ...l, quantite: ronde(l.quantite) })), autres: fiche.autres.map((l) => ({ ...l, quantite: ronde(l.quantite) })) }];
    },
    corps: () => (fiche ? ecran(fiche) : h('div')),
    reculer() {
      if (!this.ouverte) return false;
      ouvrirLieu(null);
      return true;
    },
    ouvrir(sujet) { cle = sujet?.ecran === 'entrepot' ? sujet.id : null; [tous, ajouter, plafonds, caseVue] = [false, false, new Set(), null]; },
  };
}
