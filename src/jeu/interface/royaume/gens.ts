import { nomDePage } from './rubriques';
import { BABILLARD, BOUQUETS, type Consigne, type GenreTravail, ID_JOUEUR, TRAVAUX, TRAVAUX_A_CONFIER, allerA, donnerConsignes, engager, nommerIntendant, ordonner, payer, preparerAvis, reglerAutonomie, reglerFabrication, reglerSalaire, renvoyer, retirerAvis } from '../lectures';
import { bouton, h, presser } from '../dom';
import { icone } from '../icones';
import { caseAFabriquer } from '../carteFile';
import type { Habitant } from './donnees';
import { type Candidat, type Ouvrier, type Panneau, type VueGens, direTravaux, lireGens } from './donnees-gens';
import type { Outils, Rubrique, SujetGens } from './outils';

/** L'onglet Gens : qui travaille pour moi, à quelles conditions et à quoi ; engager, renvoyer ; les avis du babillard. */

const SALAIRE_MAX = 50;

type Ecran = { genre: 'liste' } | { genre: 'travaux'; id: string; liste: Consigne[]; autonome: boolean } | { genre: 'salaire'; id: string; salaire: number } | { genre: 'renvoyer'; id: string } | { genre: 'avis'; id: string; travaux: readonly GenreTravail[] | null; permanent: boolean; priorite: 1 | 2 | 3; bras: number; zone?: Consigne['zone'] };

export function creerGens(o: Outils, fiche: (p: Habitant, plus: (HTMLElement | null)[]) => HTMLElement, habitants: () => readonly Habitant[]): Rubrique {
  const { nombre } = o;
  let vue: VueGens | null = null;
  let ecran: Ecran = { genre: 'liste' };
  /** L'écran demandé à l'ouverture, avant d'avoir lu qui est là. */
  let voulu: SujetGens | undefined;
  const offres = new Map<string, number>();
  const aller = (e: Ecran): void => { ecran = e; o.peindre(); };
  const fermer = (): void => aller({ genre: 'liste' });
  const bout = (cle: string, classe: string, texte: string, faire: () => void, inactif = false): HTMLButtonElement => {
    const b = bouton(classe, faire, texte);
    b.dataset.cle = cle;
    b.disabled = inactif;
    return b;
  };
  /** Un choix parmi quelques-uns, sur une ligne. */
  const segments = <T>(cle: string, titre: string, choix: readonly (readonly [T, string])[], actuel: T, choisir: (v: T) => void): HTMLElement => {
    const s = h('div', 'segments choix-r', ...choix.map(([v, texte], i) => {
      const b = bout(`${cle}/${i}`, '', texte, () => { choisir(v); o.peindre(); });
      presser(b, v === actuel);
      return b;
    }));
    s.setAttribute('role', 'group');
    s.setAttribute('aria-label', titre);
    return h('div', 'champ-r', h('h3', '', titre), s);
  };
  const direSalaire = (n: number): string => (n ? `${nombre(n)} pièce${n > 1 ? 's' : ''} par jour` : 'Nourri et logé');
  const salaire = (cle: string, nom: string, valeur: number, habituel: number | undefined, regler: (v: number) => void): HTMLElement =>
    h('div', 'champ-r', h('h3', '', 'Son salaire'), h('div', 'salaire-r', o.compteur({ cle, nom: `Salaire de ${nom}`, valeur, min: 0, max: SALAIRE_MAX, regler: (v) => { regler(v); o.peindre(); } }), h('p', '', h('b', '', direSalaire(valeur)), h('span', 'doux', valeur ? 'Payé chaque matin' : 'Il travaille contre un lit et ses repas'))),
      habituel && valeur !== habituel ? bout(`${cle}/habituel`, 'lien-r', `Mettre le salaire habituel : ${habituel} pièces`, () => { regler(habituel); o.peindre(); }) : null);

  // ── La liste
  function candidat(c: Candidat): HTMLElement {
    const offre = offres.get(c.id) ?? 0;
    return h('article', 'cadre-r personne-r candidat-r', h('div', 'ligne-r', o.dessinGens('candidat', c), h('p', '', h('b', '', c.nom), h('span', 'doux', `${c.metier}. ${c.phrase}.`)), o.voir(`candidat/${c.id}`, c.nom, c.ou)),
      c.attend && o.peutAgir ? salaire(`offre/${c.id}`, c.nom, offre, c.habituel, (v) => offres.set(c.id, v)) : null,
      c.attend && o.peutAgir ? h('div', 'actions-r', bout(`engager/${c.id}`, 'principal', `Engager ${c.nom}`, () => { if (o.agir((e) => engager(e, c.id, { salaire: offre, aller: true }), `${c.nom} travaille maintenant pour toi.`)?.ok) offres.delete(c.id); }, !!c.raison || c.enRoute)) : null,
      c.attend ? ((t) => (t ? h('p', 'doux', t) : null))(c.raison ?? (c.enRoute ? 'Ton personnage va lui parler, et l’engagera en arrivant.' : c.loin ? 'Il est loin : ton personnage ira lui parler.' : '')) : null);
  }
  const plusSur = (x: Ouvrier): (HTMLElement | null)[] => [
    x.plainte ? h('p', 'manque-r', x.plainte) : null,
    x.attend && o.peutAgir ? h('div', 'actions-r', bout(`prevenir/${x.id}`, 'plat-r fort', 'Aller lui dire ses ordres', () => void o.agir((e) => ordonner(e, ID_JOUEUR, { genre: 'prevenir', personneId: x.id }), `Ton personnage va parler à ${x.nom}.`))) : null,
    h('dl', 'contrat-r', h('dt', '', x.proche ? 'Famille' : 'Salaire'), h('dd', '', x.proche ? x.proche : x.salaire ? `${direSalaire(x.salaire)}. ${x.paie}.` : 'Nourri et logé'), h('dt', '', 'Dort'), h('dd', '', x.lit ?? 'Pas encore de lit à lui'), h('dt', '', 'Chaque jour'),
      h('dd', '', x.consignes.length ? h('ol', '', ...x.consignes.map((c) => h('li', '', direConsigne(c)))) : 'Ce qu’il y a à faire', x.attend ? h('span', 'doux', ' Il n’a pas encore entendu : approche-toi de lui.') : null)),
    o.peutAgir ? h('div', 'actions-r', bout(`travaux/${x.id}`, 'plat-r', 'Ses travaux', () => aller({ genre: 'travaux', id: x.id, liste: [...x.consignes], autonome: x.autonome })),
      ...(x.proche ? [] : [x.du ? bout(`payer/${x.id}`, 'plat-r fort', `Payer ${nombre(x.du)} pièces`, () => o.agir((e) => payer(e, x.id, Math.max(1, Math.round(x.du / x.salaire))), `${x.nom} est payé.`)) : bout(`salaire/${x.id}`, 'plat-r', 'Son salaire', () => aller({ genre: 'salaire', id: x.id, salaire: x.salaire })),
      bout(`renvoyer/${x.id}`, 'plat-r', 'Renvoyer', () => aller({ genre: 'renvoyer', id: x.id }))])) : null,
  ];
  const direOu = (z: Consigne['zone'], sinon: string): string => (z ? `À ${Math.round(z.rayon)} mètres à la ronde` : sinon);
  const direConsigne = (c: Consigne): string => {
    const b = BOUQUETS.find((q) => q.travaux.length === c.travaux.length && q.travaux.every((t, i) => t === c.travaux[i]));
    return `${b?.nom ?? direTravaux(c.travaux)}${c.zone ? ', dans un coin choisi' : ''}`;
  };
  const ETATS_AVIS = { a_afficher: 'À clouer', affiche: '', a_retirer: 'À retirer' } as const;
  function panneau(p: Panneau, v: VueGens): HTMLElement {
    const noms: (readonly [string | null, string])[] = [[null, 'Toi'], ...v.ouvriers.map((x) => [x.id, x.nom] as const)];
    const papier = (a: Panneau['avis'][number]): HTMLElement => h('li', `papier-r ${a.etat}`, h('b', '', BOUQUETS.find((q) => direTravaux(q.travaux) === a.travaux)?.nom ?? a.travaux), h('span', '', `${a.permanent ? 'Chaque jour' : 'Une fois'}${a.bras > 1 ? `, à ${a.bras}` : ''}${a.priorite === 3 ? ', en premier' : ''}`),
      h('span', 'qui-r', ETATS_AVIS[a.etat] || (a.pris.length ? a.pris.join(', ') : 'Personne encore')),
      o.peutAgir && a.etat !== 'a_retirer' ? ((): HTMLElement => { const b = bouton('oter-r', () => void o.agir((e) => retirerAvis(e, a.id), a.etat === 'a_afficher' ? 'Avis oublié.' : 'L’avis sera retiré.'), icone('croix')); b.dataset.cle = `oter/${a.id}`; b.setAttribute('aria-label', `Retirer l’avis : ${a.travaux}`); return b; })() : null);
    return h('section', '', h('div', 'titre-r', h('h2', '', p.nom), o.voir(`panneau/${p.id}`, p.nom, p.ou)),
      !p.bati ? o.vide('Il n’est pas encore bâti.') : h('div', '', p.avis.length ? h('ul', 'panneau-r', ...p.avis.map(papier)) : h('p', 'panneau-r rien', 'Aucun avis pour le moment.'),
        p.aClouer ? h('p', 'doux note-r', `${p.aClouer > 1 ? `${p.aClouer} feuilles attendent` : 'Une feuille attend'} : ${p.intendant === undefined ? 'ton personnage ira s’en occuper' : `${v.ouvriers.find((x) => x.id === p.intendant)?.nom ?? 'quelqu’un'} ira s’en occuper`}.`) : null,
        o.peutAgir ? h('div', 'actions-r', bout(`avis/${p.id}`, 'principal', 'Nouvel avis', () => aller({ genre: 'avis', id: p.id, travaux: null, permanent: false, priorite: 2, bras: 1 })),
          p.aClouer && p.intendant === undefined ? bout(`clouer/${p.id}`, 'plat-r', 'Aller l’afficher', () => void o.agir((e) => ordonner(e, ID_JOUEUR, { genre: 'afficher', babillardId: p.id }), 'Ton personnage y va.')) : null) : null,
        o.peutAgir && v.ouvriers.length && v.ouvriers.length < 4 ? segments(`tient/${p.id}`, 'Qui tient le panneau ?', noms, p.intendant ?? null, (id) => void o.agir((e) => nommerIntendant(e, p.id, id), id === null ? 'Tu tiens le panneau.' : 'C’est entendu.')) : null));
  }
  function liste(v: VueGens): HTMLElement {
    const n = v.ouvriers.length;
    const miens = new Map(v.ouvriers.map((x) => [x.id, x]));
    return h('div', '',
      v.ouvert ? h('div', 'resume-r trois', o.tuile(nombre(n), n > 1 ? 'ouvriers' : 'ouvrier'), o.tuile(nombre(v.parJour), v.parJour > 1 ? 'pièces par jour' : 'pièce par jour', v.parJour > v.pieces), o.tuile(nombre(v.accueil!.places), v.accueil!.places > 1 ? 'places libres' : 'place libre')) : null,
      v.candidats.length ? o.section('Quelqu’un se présente', h('div', 'fiches-r', ...v.candidats.map(candidat))) : null,
      o.section('Au travail', h('div', 'fiches-r', ...habitants().map((p) => fiche(p, miens.has(p.id) ? plusSur(miens.get(p.id)!) : [])))),
      v.accueil && !v.candidats.length ? h('p', 'vide-r accueil-r', v.accueil.phrase) : null,
      ...v.panneaux.map((p) => panneau(p, v)),
      v.ouvert && !v.panneaux.length ? o.section('Babillard', o.vide(`Pose un babillard : tes gens y liront les travaux à faire, à ${BABILLARD.zone} mètres à la ronde.`)) : null);
  }

  // ── Les écrans intérieurs
  const ecranDe = (titre: string, ...corps: (HTMLElement | null)[]): HTMLElement => {
    const b = bouton('retour-r', fermer, icone('retour'), h('span', '', nomDePage('Gens')));
    b.dataset.cle = 'retour-gens';
    return h('div', 'une-r ecran-r', b, h('h2', '', titre), ...corps);
  };
  /** Trop loin pour se parler : le personnage peut le rejoindre. */
  const allerVoir = (x: Ouvrier): HTMLElement | null => (x.aPortee ? null : bout(`rejoindre/${x.id}`, 'plat-r', `Il n’entend pas : aller voir ${x.nom}`, () => void o.agir((s) => allerA(s, x.ou), `Ton personnage va voir ${x.nom}.`)));
  function travaux(e: Extract<Ecran, { genre: 'travaux' }>, x: Ouvrier): HTMLElement {
    const bouger = (i: number, d: number): void => { const l = [...e.liste]; [l[i], l[i + d]] = [l[i + d]!, l[i]!]; aller({ ...e, liste: l }); };
    const petit = (cle: string, nom: string, dire: string, faire: () => void, inactif = false): HTMLElement => { const b = bout(cle, `petit-r ${nom}`, '', faire, inactif); b.append(icone(nom === 'oter' ? 'croix' : 'retour')); b.setAttribute('aria-label', dire); return b; };
    const ajouter = (t: readonly GenreTravail[]): void => aller({ ...e, liste: [...e.liste, { travaux: t }] });
    const placer = (i: number, zone?: Consigne['zone']): Consigne[] => e.liste.map((c, j) => { if (j !== i) return c; const { zone: _avant, ...reste } = c; return zone ? { ...reste, zone } : reste; });
    const choisir = (i: number): void => o.zoner!(e.liste[i]!.travaux, e.liste[i]!.zone, (z) => aller(z ? { ...e, liste: placer(i, z) } : e));
    return ecranDe(`Les travaux de ${x.nom}`, h('p', 'doux', `Chaque jour, il fait le premier de la liste qui a besoin de lui, puis le suivant.`),
      e.liste.length ? h('ol', 'cadre-r liste-r', ...e.liste.map((c, i) => h('li', 'ligne-r', h('b', 'rang-r', String(i + 1)), h('p', '', h('b', '', direConsigne({ travaux: c.travaux })), h('span', 'ou-r', h('span', 'doux', direOu(c.zone, 'Partout')), o.zoner ? bout(`zone/${i}`, 'lien-r', c.zone ? 'Changer' : 'Choisir un coin', () => choisir(i)) : null, c.zone ? bout(`partout/${i}`, 'lien-r', 'Partout', () => aller({ ...e, liste: placer(i) })) : null)),
        petit(`monter/${i}`, 'monter', 'Monter', () => bouger(i, -1), !i), petit(`descendre/${i}`, 'descendre', 'Descendre', () => bouger(i, 1), i === e.liste.length - 1), petit(`oter/${i}`, 'oter', 'Enlever', () => aller({ ...e, liste: e.liste.filter((_, j) => j !== i) }))))) : o.vide('Rien de prévu : il prend ce qu’il y a à faire.'),
      h('h3', '', 'Ajouter'), h('div', 'puces-r', ...BOUQUETS.filter((b) => !e.liste.some((c) => direTravaux(c.travaux) === direTravaux(b.travaux))).map((b) => bout(`plus/${b.id}`, 'puce-r', b.nom, () => ajouter(b.travaux)))),
      h('details', 'precis-r', h('summary', '', 'Un travail précis'), h('div', 'puces-r', ...TRAVAUX_A_CONFIER.filter((t) => !e.liste.some((c) => c.travaux.length === 1 && c.travaux[0] === t)).map((t) => bout(`seul/${t}`, 'puce-r', TRAVAUX[t].nom, () => ajouter([t]))))),
      segments('autonome', 'Quand rien de cela n’est à faire', [[true, 'Il aide ailleurs'], [false, 'Il se repose']], e.autonome, (a) => { e.autonome = a; }),
      caseAFabriquer(`fabriquer/${x.id}`, x.fabrique, (oui) => void o.agir((s) => reglerFabrication(s, x.id, oui), oui ? `${x.nom} fabriquera ce qui manque.` : `${x.nom} ne fabriquera plus pour les entrepôts.`)),
      x.aPortee ? null : h('p', 'doux note-r', `${x.nom} est trop loin pour t’entendre : il le saura quand vous vous croiserez.`),
      h('div', 'actions-r', bout('donner', 'principal', 'Donner ces ordres', () => {
        const r = o.agir((s) => donnerConsignes(s, x.id, e.liste), `C’est dit à ${x.nom}.`);
        if (!r?.ok) return;
        if (e.autonome !== x.autonome) o.agir((s) => reglerAutonomie(s, x.id, e.autonome), r.avis ?? `C’est dit à ${x.nom}.`);
        fermer();
      })));
  }
  function avis(e: Extract<Ecran, { genre: 'avis' }>, p: Panneau): HTMLElement {
    const memes = (t: readonly GenreTravail[]): boolean => !!e.travaux && direTravaux(t) === direTravaux(e.travaux);
    const puce = (cle: string, nom: string, t: readonly GenreTravail[]): HTMLElement => { const b = bout(cle, 'puce-r', nom, () => aller({ ...e, travaux: t })); presser(b, memes(t)); return b; };
    const precis = !!e.travaux && !BOUQUETS.some((b) => memes(b.travaux));
    const details = h('details', 'precis-r', h('summary', '', 'Un travail précis'), h('div', 'puces-r', ...TRAVAUX_A_CONFIER.map((t) => puce(`avis-seul/${t}`, TRAVAUX[t].nom, [t]))));
    details.open = precis;
    return ecranDe('Nouvel avis', h('h3', '', 'Quel travail ?'), h('div', 'puces-r', ...BOUQUETS.map((b) => puce(`avis-plus/${b.id}`, b.nom, b.travaux))), details,
      segments('permanent', 'Combien de fois ?', [[false, 'Une fois'], [true, 'Chaque jour']], e.permanent, (x) => { e.permanent = x; }),
      segments('presse', 'Est-ce pressé ?', [[1, 'Pas pressé'], [2, 'Normal'], [3, 'En premier']] as const, e.priorite, (x) => { e.priorite = x; }),
      h('div', 'champ-r', h('h3', '', 'Combien de personnes ?'), o.compteur({ cle: 'bras', nom: 'Personnes', valeur: e.bras, min: 1, max: 10, regler: (n) => aller({ ...e, bras: n }) })),
      o.zoner ? h('div', 'champ-r', h('h3', '', 'Où ?'), h('span', 'ou-r', h('span', '', direOu(e.zone, `À ${BABILLARD.zone} mètres autour du babillard`)), bout('avis-zone', 'lien-r', e.zone ? 'Changer' : 'Choisir un coin', () => o.zoner!(e.travaux!, e.zone, (z) => aller(z ? { ...e, zone: z } : e)), !e.travaux), e.zone ? bout('avis-partout', 'lien-r', 'Autour du babillard', () => { const { zone: _z, ...reste } = e; aller(reste); }) : null)) : null,
      h('p', 'doux note-r', `${p.intendant === undefined ? 'Ton personnage' : 'La personne qui tient le panneau'} ira clouer la feuille.`),
      h('div', 'actions-r', bout('preparer', 'principal', 'Afficher cet avis', () => {
        if (o.agir((s) => preparerAvis(s, p.id, { travail: { travaux: e.travaux!, ...(e.zone && { zone: e.zone }) }, permanent: e.permanent, priorite: e.priorite, bras: e.bras }), 'L’avis est prêt à être cloué.')?.ok) fermer();
      }, !e.travaux)));
  }
  return {
    lire(etat) {
      vue = lireGens(etat);
      if (voulu?.ecran === 'entrepot') voulu = undefined;
      if (voulu) {
        const { id } = voulu;
        const genre = voulu.ecran as Exclude<SujetGens['ecran'], 'entrepot' | 'personne' | 'heritier' | 'couleurs'>;
        const x = vue?.ouvriers.find((q) => q.id === id);
        voulu = undefined;
        ecran = genre === 'avis' ? { genre, id, travaux: null, permanent: false, priorite: 2, bras: 1 } : !x ? { genre: 'liste' } : genre === 'travaux' ? { genre, id, liste: [...x.consignes], autonome: x.autonome } : genre === 'salaire' ? { genre, id, salaire: x.salaire } : { genre, id };
      }
      return vue;
    },
    corps() {
      if (!vue) return h('div');
      const e = ecran;
      if (e.genre === 'avis') {
        const p = vue.panneaux.find((x) => x.id === e.id);
        if (p) return avis(e, p);
      } else if (e.genre !== 'liste') {
        const x = vue.ouvriers.find((q) => q.id === e.id);
        if (x && e.genre === 'travaux') return travaux(e, x);
        if (x && e.genre === 'salaire') return ecranDe(`Le salaire de ${x.nom}`, salaire('regler', x.nom, e.salaire, undefined, (v) => { e.salaire = v; }), h('p', 'doux note-r', `Tu as ${nombre(vue.pieces)} pièces.`),
          h('div', 'actions-r', bout('fixer', 'principal', 'Fixer ce salaire', () => { if (o.agir((s) => reglerSalaire(s, x.id, e.salaire), `${x.nom} : ${direSalaire(e.salaire).toLowerCase()}.`)?.ok) fermer(); }, e.salaire === x.salaire || !x.aPortee), allerVoir(x)));
        if (x && e.genre === 'renvoyer') return ecranDe(`Renvoyer ${x.nom} ?`, h('p', '', `Il pose ce qu’il porte et quitte le pays.${x.du ? ` Tu lui dois ${nombre(x.du)} pièces : elles lui seront payées.` : ''}`),
          h('div', 'actions-r', bout('garder', 'plat-r', 'Le garder', fermer), bout('partir', 'principal', 'Le renvoyer', () => { if (o.agir((s) => renvoyer(s, x.id), `${x.nom} s’en va.`)?.ok) fermer(); }, !x.aPortee), allerVoir(x)));
      }
      // La personne ou le panneau a disparu pendant qu'on choisissait.
      ecran = { genre: 'liste' };
      return liste(vue);
    },
    reculer() {
      if (ecran.genre === 'liste') return false;
      fermer();
      return true;
    },
    ouvrir(sujet) {
      ecran = { genre: 'liste' };
      voulu = sujet && !['personne', 'heritier', 'couleurs'].includes(sujet.ecran) ? sujet : undefined;
    },
  };
}
