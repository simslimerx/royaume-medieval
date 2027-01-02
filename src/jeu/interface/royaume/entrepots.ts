import type { EtatJeu } from '../../contrat';
import { type IdRessource, RESSOURCES } from '../../../donnees/ressources';
import { bouton, h, presser } from '../dom';
import { casesLibres, cranMoins, cranPlus, direLieu, direLigne, donnerCase, partsDeCases, premierCran, retirerCase } from '../entrepots';
import { icone } from '../icones';
import { insecables } from '../mode';
import { type FicheEntrepot, ID_JOUEUR, type LigneEntrepot, type VueCases, type VueEntrepot, garderAujourdhui, limiterEntrepot, lireCasesDuLieu, lireChoixDeCase, lireEntrepot, lireEntrepots, ordonner, prioriteEntrepot, reglerEntrepot, reglerTransit } from '../lectures';
import type { Outils, Rubrique } from './outils';

/** Royaume, Domaine, Réserves : les lieux où l'on range, une ligne chacun ; et l'écran d'un lieu, ses cases et ce qu'on veut toujours y avoir. Rien n'est décidé ici : tout vient de `src/simulation/entrepots.ts`. */

export interface RubriqueEntrepots extends Rubrique {
  /** Un lieu est ouvert : son écran prend la place de la page. */
  readonly ouverte: boolean;
  /** Sa rangée repliée dans la page Réserves ; null : on n'a encore rien où ranger. */
  lieux(): { droite: string; dedans(): HTMLElement[] } | null;
}
/** « − » et « + » tenus : après ce temps, un cran, puis un autre (ms). */
const [TENIR, CRAN] = [420, 170];
const COMMENT = ['Un transporteur regarnit jusqu’au nombre voulu. Sans lui, tes gens le font à leurs moments libres.', 'S’il n’y en a nulle part, tes gens du métier en fabriquent.', 'Tes chantiers, tes ateliers et tes repas peuvent quand même y prendre.'];
const PRIORITES = [[1, 'En dernier'], [2, 'Normal'], [3, 'En premier']] as const;

export function creerEntrepots(o: Outils): RubriqueEntrepots {
  const { nombre, std } = o;
  let lieux: readonly VueEntrepot[] = [];
  let fiche: FicheEntrepot | null = null;
  let cle: string | null = null;
  let dernier: EtatJeu | null = null;
  /** Les rangements à cases de ce lieu, et ce que l'on peut y mettre. */
  let depots: readonly VueCases[] = [];
  let choix: readonly IdRessource[] = [];
  const relire = (): void => { fiche = cle !== null && dernier ? lireEntrepot(dernier, cle) : null; depots = fiche && dernier ? lireCasesDuLieu(dernier, fiche.cle) : []; choix = depots.length ? lireChoixDeCase(dernier!) : []; };
  /** Ce qui était déplié dans un autre lieu se referme ; la page Réserves, elle, se retrouve comme on l'a laissée. */
  const replier = (): void => {
    for (const k of ['lieu-ajouter', 'lieu-ordre', 'lieu-comment', ...Array.from({ length: 12 }, (_, i) => `lieu-case/${i}`)]) if (std.plis.ouvert(k)) std.plis.basculer(k);
    const la = std.plis.choisi('lieu');
    if (la) std.plis.choisir('lieu', la);
  };
  /** Une case rendue, mais pas vide : sa ligne le dit, tant qu'elle ne l'est pas. */
  let rendue: string | null = null;
  const ouvrirLieu = (c: string | null): void => { [cle, rendue] = [c, null]; replier(); relire(); o.peindre(); };
  const bout = (id: string, classe: string, texte: string, faire: () => void, inactif = false): HTMLButtonElement => {
    const b = bouton(classe, faire, texte);
    b.dataset.cle = `entrepot/${id}`;
    b.disabled = inactif;
    return b;
  };

  // ── Dans la page Réserves
  /** Un lieu par ligne, ceux que l'on a réglés d'abord. */
  function liste(): { droite: string; dedans(): HTMLElement[] } | null {
    if (!lieux.length) return null;
    const regles = lieux.filter((l) => l.reglees || l.transit);
    return {
      droite: regles.length ? `${regles.length} réglée${regles.length > 1 ? 's' : ''}` : 'Rien de réglé',
      dedans: () => [...regles, ...lieux.filter((l) => !l.reglees && !l.transit)].map((l) => o.std.ligne({
        dessin: icone(l.maisonId === undefined ? 'reserve' : 'maison'), titre: l.nom, sous: direLieu(l),
        boutons: [o.std.bouton({ texte: 'Régler', cle: `entrepot/${l.cle}`, dit: `${l.nom} : ${direLieu(l)}. Quantités à garder`, clair: true, faire: () => ouvrirLieu(l.cle) })],
      })),
    };
  }

  // ── Un lieu
  const regler = (f: FicheEntrepot, r: IdRessource, n: number): void => void o.agir((e) => reglerEntrepot(e, f.cle, r, n));
  const limiter = (f: FicheEntrepot, r: IdRessource, n: number | null): void => void o.agir((e) => limiterEntrepot(e, f.cle, r, n));
  /** Plus rien de réglé pour cette ressource : ni quantité, ni « au plus ». */
  const retirer = (f: FicheEntrepot, r: IdRessource): void => void o.agir((e) => { const x = limiterEntrepot(e, f.cle, r, null); return x.ok ? reglerEntrepot(x.etat, f.cle, r, 0) : x; });
  /** Moins, le nombre, plus. Toucher : un cran ; tenir : d'un cran à l'autre, et l'on ne règle qu'en levant le doigt. Sans `ecrire`, le nombre ne s'écrit pas. */
  function compteur(id: string, nom: string, valeur: number, moins: (n: number) => number, plus: (n: number) => number, faire: (n: number) => void, ecrire = true): HTMLElement {
    const champ = h(ecrire ? 'input' : 'b') as HTMLInputElement;
    const montrer = (n: number): void => { if (ecrire) champ.value = String(n); else champ.textContent = String(n); };
    if (ecrire) {
      Object.assign(champ, { type: 'text', inputMode: 'numeric', autocomplete: 'off' });
      champ.dataset.cle = `entrepot/champ/${id}`;
      champ.setAttribute('aria-label', nom);
      champ.addEventListener('focus', () => champ.select());
      champ.addEventListener('change', () => { const n = parseInt(champ.value, 10); if (Number.isFinite(n)) faire(Math.max(0, n)); else montrer(valeur); });
      champ.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') champ.blur(); });
    }
    montrer(valeur);
    const pas = (cran: (n: number) => number, signe: string, dit: string): HTMLButtonElement => {
      let n = valeur;
      let attente: ReturnType<typeof setTimeout> | undefined;
      let tenu = false;
      const b = bout(`${dit}/${id}`, '', signe, () => { if (tenu) tenu = false; else faire(cran(valeur)); }, cran(valeur) === valeur);
      const suite = (): void => { tenu = true; n = cran(n); montrer(n); attente = setTimeout(suite, CRAN); };
      b.addEventListener('pointerdown', (e) => { if (e.button) return; clearTimeout(attente); [n, tenu] = [valeur, false]; attente = setTimeout(suite, TENIR); });
      b.addEventListener('pointerup', () => { clearTimeout(attente); if (tenu && n !== valeur) faire(n); });
      // Le doigt a glissé ailleurs : rien n'est réglé.
      for (const fin of ['pointercancel', 'pointerleave'] as const) b.addEventListener(fin, () => { clearTimeout(attente); if (tenu) montrer(valeur); });
      b.addEventListener('contextmenu', (e) => e.preventDefault());
      b.setAttribute('aria-label', `${nom} : ${dit}`);
      return b;
    };
    return h('div', 'compteur-std', pas(moins, '−', 'moins'), champ, pas(plus, '+', 'plus'));
  }
  const manqueDeLigne = (l: LigneEntrepot): boolean => l.garder > 0 && l.garder - l.quantite >= Math.min(1, l.garder) - 1e-6;
  /** C'est au joueur de faire quelque chose : la phrase se montre tout de suite. */
  const aToi = (l: LigneEntrepot): boolean => !!l.phrase && !l.enRoute && !l.attente;
  /** « Au plus », « Ne plus garder », et ce que le jeu en dit. */
  function details(f: FicheEntrepot, l: LigneEntrepot): HTMLElement {
    const r = l.ressource;
    const max = l.max;
    return h('div', 'dedans-std details-lieu',
      l.phrase && !aToi(l) ? h('p', 'raison-lieu doux', insecables(l.phrase)) : null,
      l.fabrique ? h('p', 'raison-lieu doux', insecables(`Se fabrique ici : ${l.fabrique}.`)) : null,
      o.peutAgir || max !== undefined ? std.ligne({ titre: 'Au plus', sous: max === undefined ? 'Sans limite' : max ? 'Le reste va ailleurs' : 'Rien de cela ici', boutons: !o.peutAgir ? [h('b', 'total-std', nombre(max!))] : max === undefined
        ? [std.bouton({ texte: 'Limiter', cle: `entrepot/limiter/${r}`, dit: `${l.nom} : limiter ce que l’on range ici`, clair: true, faire: () => limiter(f, r, Math.max(l.garder, Math.min(l.plafond - 1, Math.ceil(l.quantite)))) })]
        : [compteur(`max/${r}`, `${l.nom}, au plus`, max, cranMoins, (n) => cranPlus(n, l.plafond), (n) => limiter(f, r, n)), std.bouton({ texte: 'Libre', cle: `entrepot/sans/${r}`, dit: `${l.nom} : sans limite`, clair: true, faire: () => limiter(f, r, null) })] }) : null,
      o.peutAgir ? std.ligne({ titre: 'Ne plus garder', sous: 'Ce qui est là reste là', boutons: [std.bouton({ texte: 'Retirer', cle: `entrepot/retirer/${r}`, dit: `Ne plus garder : ${l.nom}`, clair: true, faire: () => retirer(f, r) })] }) : null);
  }
  function ligne(f: FicheEntrepot, l: LigneEntrepot): HTMLElement[] {
    const la = std.plis.choisi('lieu') === l.ressource;
    const n = Math.floor(l.quantite + 1e-6);
    const q = { a: n, ...(manqueDeLigne(l) && { faut: l.garder }) };
    const compte = std.quantite(l.nom, q);
    compte.setAttribute('aria-hidden', 'true');
    const nom = bouton('nom-lieu', () => { std.plis.choisir('lieu', l.ressource); o.peindre(); }, h('b', '', l.nom), compte);
    nom.dataset.cle = `entrepot/nom/${l.ressource}`;
    nom.setAttribute('aria-expanded', String(la));
    nom.setAttribute('aria-label', `${l.nom} : ${direLigne(l, nombre)}${l.phrase ? `. ${l.phrase}` : ''}`);
    const max = Math.max(l.auPlus, l.garder);
    return [h('div', 'ligne-r', o.dessinRes('entrepot', l.ressource), nom, o.peutAgir ? compteur(l.ressource, `${l.nom} à garder`, l.garder, cranMoins, (x) => cranPlus(x, max), (x) => regler(f, l.ressource, x)) : h('b', 'total-std', nombre(l.garder))), ...(aToi(l) ? [h('p', 'raison-lieu manque-r sous-lieu', insecables(l.phrase!))] : []), ...(la ? [details(f, l)] : [])];
  }
  /** Un petit bouton, image et nom : « Bois, 64 ». */
  const puce = (id: string, r: IdRessource, dit: string, texte: string, faire: () => void, inactif: boolean): HTMLElement => {
    const p = bouton('puce-lieu', faire, o.dessinRes(id.split('/')[0]!, r), h('span', '', texte));
    p.dataset.cle = `entrepot/${id}`;
    p.disabled = inactif;
    p.setAttribute('aria-label', dit);
    return p;
  };
  /** Oui ou non, juste avant les quantités : on y dépose en passant, rien n'y reste. */
  function transit(f: FicheEntrepot): HTMLElement | null {
    if (!o.peutAgir) return f.transit ? h('p', 'doux', 'Dépôt de transit') : null;
    const regler_ = (oui: boolean): void => void o.agir((e) => reglerTransit(e, f.cle, oui), oui ? 'Tes gens y déposeront en passant.' : 'Ce n’est plus un dépôt de transit.');
    const q = std.demanderOui({ bouton: { texte: 'Oui', cle: 'entrepot/transit/oui', dit: 'Dépôt de transit : oui', clair: !f.transit, faire: () => regler_(true) }, question: 'En faire un dépôt de transit ?', sous: 'Ses quantités à garder s’effacent', sansRetour: f.reglees > 0 && !f.transit });
    presser(q.bouton, !!f.transit);
    const non = std.bouton({ texte: 'Non', cle: 'entrepot/transit/non', dit: 'Dépôt de transit : non', clair: true, faire: () => { if (f.transit) regler_(false); } });
    presser(non, !f.transit);
    return h('section', 'transit-lieu', std.rangees([], '', [std.ligne({ titre: 'Dépôt de transit', sous: f.transit?.bloque ? '' : f.transit ? { court: 'Rien n’y reste', entier: 'Tes gens y déposent en passant. Celui qui remplit les dépôts le vide vers les autres, dans l’ordre de sa liste.' } : 'On y dépose, rien n’y reste', ...(f.transit?.bloque && { note: f.transit.bloque }), boutons: [non, q.bouton] }), ...q.question]));
  }
  function aGarder(f: FicheEntrepot): HTMLElement | null {
    if (f.transit) return null;
    const ajouter = (): HTMLElement[] => [h('div', 'puces-lieu', ...f.autres.map((a) => {
      const n = Math.floor(a.quantite + 1e-6);
      return puce(`ajout/${a.ressource}`, a.ressource, a.auPlus < 1 ? `${a.nom} : plus de place à promettre` : `Garder : ${a.nom}${n ? `, ${nombre(n)} ici` : ''}`, n ? `${a.nom}, ${nombre(n)}` : a.nom, () => { if (std.plis.ouvert('lieu-ajouter')) std.plis.basculer('lieu-ajouter'); regler(f, a.ressource, premierCran(a.quantite, a.auPlus)); }, a.auPlus < 1);
    }))];
    return h('section', '', h('h2', '', 'À garder'), std.rangees(o.peutAgir && f.autres.length ? [{ cle: 'lieu-ajouter', titre: 'Ajouter', droite: String(f.autres.length), dedans: ajouter }] : [], 'garder-lieu',
      f.lignes.length ? f.lignes.flatMap((l) => ligne(f, l)) : [h('p', 'doux rien-lieu', 'Rien de réglé. Choisis ce que tu veux toujours avoir ici.')]));
  }

  // ── Les cases d'un lieu
  /** Une section par rangement ; ceux qui n'ont qu'une case se comptent ensemble, comme une rangée. */
  function groupes(): { titre: string; l: VueCases[] }[] {
    const g = depots.reduce<VueCases[][]>((l, d) => { const avec = d.cases.length === 1 ? l.find((x) => x[0]!.nom === d.nom && x[0]!.cases.length === 1) : undefined; if (avec) avec.push(d); else l.push([d]); return l; }, []);
    return g.map((l) => {
      const memes = g.filter((x) => x[0]!.nom === l[0]!.nom);
      return { l, titre: g.length < 2 ? '' : `${l[0]!.nom}${memes.length > 1 ? ` ${memes.indexOf(l) + 1}` : ''} : ` };
    });
  }
  function lesCases({ titre, l }: { titre: string; l: VueCases[] }, i: number): HTMLElement {
    const cases = l.flatMap((d) => d.cases.map((c) => ({ ...c, par: d.par })));
    const libres = casesLibres(l);
    const ids = l.map((d) => d.objetId);
    const compte = `${titre}${cases.length} case${cases.length > 1 ? 's' : ''}, ${cases.length > 1 ? (libres ? `${libres} libre${libres > 1 ? 's' : ''}` : 'aucune libre') : libres ? 'libre' : 'prise'}`;
    const vues = h('div', 'petites-cases', ...cases.map((c, k) => {
      const r = c.ressource ?? c.choix;
      const e = h('span', r ? '' : 'libre-lieu', r ? o.dessinRes(`case/${i}/${k}`, r) : null);
      e.style.setProperty?.('--plein', `${Math.round((c.quantite / c.par) * 100)}%`);
      return e;
    }));
    vues.setAttribute('aria-hidden', 'true');
    const parts = partsDeCases(l).map((p) => {
      const nom = RESSOURCES[p.ressource].nom;
      return std.ligne({ dessin: o.dessinRes(`cases/${i}`, p.ressource), titre: nom, sous: `${nombre(Math.floor(p.quantite + 1e-6))} sur ${nombre(p.place)}`, ...(rendue === `${i}/${p.ressource}/${p.cases}` && { note: 'Une case sera libre quand elle sera vide' }), boutons: [o.peutAgir
        ? compteur(`cases/${i}/${p.ressource}`, `${nom}, cases`, p.cases, (n) => (p.retirable ? p.cases - 1 : n), (n) => (libres ? p.cases + 1 : n), (n) => { const x = o.agir((e) => (n > p.cases ? donnerCase : retirerCase)(e, ids, p.ressource)); rendue = n < p.cases && x?.ok && x.avis ? `${i}/${p.ressource}/${p.cases}` : null; }, false)
        : h('b', 'total-std', nombre(p.cases))] });
    });
    return h('section', '', h('h2', '', compte), std.rangees(o.peutAgir && libres ? [{ cle: `lieu-case/${i}`, titre: 'Donner une case', droite: `${libres} libre${libres > 1 ? 's' : ''}`, dedans: () => [h('div', 'puces-lieu', ...choix.map((r) => puce(`donner/${i}/${r}`, r, `Donner une case : ${RESSOURCES[r].nom}`, RESSOURCES[r].nom, () => void o.agir((e) => donnerCase(e, ids, r)), false)))] }] : [], '', [vues, ...parts]));
  }
  function ecran(f: FicheEntrepot): HTMLElement {
    const retour = bouton('retour-lieu', () => ouvrirLieu(null), icone('retour'));
    retour.dataset.cle = 'retour-reserves';
    retour.setAttribute('aria-label', 'Revenir à Réserves');
    const plein = f.occupe >= f.capacite - 1e-6;
    const manque = f.id !== undefined && f.lignes.some(manqueDeLigne);
    const ordre = PRIORITES.find(([v]) => v === f.priorite)![1];
    const segments = (): HTMLElement[] => {
      const s = h('div', 'segments choix-r', ...PRIORITES.map(([v, texte]) => { const b = bout(`priorite/${v}`, '', texte, () => void o.agir((e) => prioriteEntrepot(e, f.cle, v))); presser(b, v === f.priorite); return b; }));
      s.setAttribute('role', 'group');
      s.setAttribute('aria-label', 'Remplir ce lieu');
      return [s];
    };
    const boutons = [manque ? bout('remplir', 'large-lieu', 'Remplir maintenant', () => void o.agir((e) => ordonner(e, ID_JOUEUR, { genre: 'remplir', entrepotId: f.id! }), 'Ton personnage s’en charge.')) : null,
      f.occupe >= 1 ? bout('aujourdhui', 'large-lieu clair', 'Garder ce qu’il y a', () => void o.agir((e) => garderAujourdhui(e, f.cle), 'C’est noté : ces quantités seront regarnies.')) : null].flatMap((b) => b ?? []);
    boutons.find((b) => b.dataset.cle === 'entrepot/aujourdhui')?.setAttribute('aria-label', 'Garder ce qu’il y a aujourd’hui');
    return h('div', 'std-r ecran-r entrepot-r', h('div', 'tete-lieu', retour, h('h2', '', f.nom), std.voir(`entrepot/${f.cle}`, f.nom, f)),
      h('p', `place-lieu ${plein ? 'manque-r' : 'doux'}`, `${plein ? 'Plein' : 'Place prise'} : ${nombre(Math.floor(f.occupe + 1e-6))} ${plein ? 'pour' : 'sur'} ${nombre(f.capacite)}`), std.jauge(f.occupe / Math.max(1, f.capacite), plein ? 'mal' : ''),
      ...groupes().map(lesCases), transit(f), aGarder(f), o.peutAgir && boutons.length && !f.transit ? h('div', 'deux-lieu', ...boutons) : null,
      std.rangees([...(f.id !== undefined && !f.transit && o.peutAgir ? [{ cle: 'lieu-ordre', titre: 'Remplir ce lieu', droite: ordre, dedans: segments }] : []), { cle: 'lieu-comment', titre: 'Comment ça marche', dedans: () => COMMENT.map((t) => h('p', 'comment-lieu', t)) }], 'suite-r'));
  }
  return {
    get ouverte() { return cle !== null && fiche !== null; },
    lieux: liste,
    lire(etat) {
      dernier = etat;
      lieux = lireEntrepots(etat);
      relire();
      // Le bâtiment n'est plus là : on revient à la page.
      if (!fiche) cle = null;
      const ronde = (q: number): number => Math.floor(q + 1e-6);
      return [depots.map((d) => [d.objetId, d.cases.map((c) => [c.choix, c.ressource, ronde(c.quantite)])]), choix, lieux.map((l) => [l.cle, l.nom, l.reglees, l.tenues, l.priorite, l.transit]), fiche && { ...fiche, occupe: ronde(fiche.occupe), lignes: fiche.lignes.map((l) => ({ ...l, quantite: ronde(l.quantite) })), autres: fiche.autres.map((l) => ({ ...l, quantite: ronde(l.quantite) })) }];
    },
    corps: () => (fiche ? ecran(fiche) : h('div')),
    reculer() {
      if (!this.ouverte) return false;
      ouvrirLieu(null);
      return true;
    },
    ouvrir(sujet) { [cle, rendue] = [sujet?.ecran === 'entrepot' ? sujet.id : null, null]; },
  };
}
