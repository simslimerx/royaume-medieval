import type { IdMetier } from '../../../donnees/metiers';
import { bouton, h } from '../dom';
import {
  ID_JOUEUR, LONGUEUR_NOM, type Couleurs, DESSINS_FANION, type DessinFanion, TEINTES, type Teinte, choisirCouleurs, type VueEnfant, type VueLignee, type VuePromis, adopter, choisirMetierEnfant, choisirSexe, demanderEnMariage, fixerNoces, lireChronique, lireLignee, PIERRE, choisirHeritier, donnerUneTerre, doter, lireAncien, lireArbre, passerLaMain, voulezPierre, neplusSouhaiter, nomDeMaisonPropose, nommerMaison, offrirA, prenomPropose, renommer, repondreAuParti, sePromener, souhaiterUnEnfant,
} from '../lectures';
import { insecables } from '../mode';
import type { EtatJeu } from '../../contrat';
import type { Outils, Rubrique } from './outils';

/** L'écran « Ma famille » (maquette b19) : ce qui attend ta réponse, l'arbre, tes enfants, qui te plaît, et la page de chacun. */
const ans = (n: number): string => (n < 1 ? 'moins d’un an' : `${n} an${n > 1 ? 's' : ''}`);
const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
type Ecran = { genre: 'tout' } | { genre: 'personne'; id: string } | { genre: 'lettre' } | { genre: 'metier'; id: string } | { genre: 'heritier'; sur?: boolean } | { genre: 'couleurs'; c: Couleurs };

export function creerMaFamille(o: Outils): Rubrique {
  let vue: VueLignee | null = null;
  let etat: EtatJeu | null = null;
  let ecran: Ecran = { genre: 'tout' };
  let essai = 0;
  /** Rang de l'aïeul que montre l'arbre ; absent : toi. */
  let aieul: number | undefined;
  /** Ce qui est tapé dans un champ de nom, tant qu'on n'a pas gardé. */
  const saisies = new Map<string, string>();
  const aller = (e: Ecran): void => { ecran = e; o.peindre(); };
  const bout = (cle: string, classe: string, texte: string, faire: () => void, inactif = false): HTMLButtonElement => {
    const b = bouton(classe, faire, texte);
    b.dataset.cle = cle;
    b.disabled = inactif;
    return b;
  };
  /** Un nom à écrire, « Au hasard », et « Garder ». */
  const nommer = (cle: string, titre: string, actuel: string, hasard: () => string, garder: (v: string) => void): HTMLElement => {
    const champ = h('input', 'nom-r');
    Object.assign(champ, { type: 'text', value: saisies.get(cle) ?? actuel, maxLength: LONGUEUR_NOM, autocomplete: 'off', enterKeyHint: 'done' });
    champ.dataset.cle = `nom/${cle}`;
    champ.setAttribute('aria-label', titre);
    const fini = (): void => { const v = champ.value; saisies.delete(cle); garder(v); };
    champ.addEventListener('input', () => saisies.set(cle, champ.value));
    champ.addEventListener('keydown', (t) => { t.stopPropagation(); if (t.key === 'Enter') { champ.blur(); fini(); } });
    return h('div', 'nommer-r', champ, bout(`hasard/${cle}`, 'plat-r', 'Au hasard', () => { champ.value = hasard(); saisies.set(cle, champ.value); }), bout(`garder/${cle}`, 'principal', 'Garder', fini));
  };
  const tete = (p: { id: string; nom: string; age: number; personne: VueEnfant['personne']; parti?: boolean }, choisi = false): HTMLElement => {
    const b = bouton(`tete-r${choisi ? ' attend' : ''}${p.parti ? ' parti' : ''}`, () => aller({ genre: 'personne', id: p.id }), o.dessinGens(`arbre/${JSON.stringify(p.personne)}`, p), h('b', '', p.id === ID_JOUEUR ? 'Toi' : p.nom), h('span', 'doux', ans(p.age)));
    b.dataset.cle = `tete/${p.id}`;
    b.setAttribute('aria-label', `${p.nom}, ${ans(p.age)} : sa page`);
    return b;
  };
  const agir = (f: Parameters<Outils['agir']>[0], dit?: string): boolean => !!o.agir(f, dit)?.ok;

  // ── Ce qui attend une réponse
  function questions(v: VueLignee): HTMLElement[] {
    const l: HTMLElement[] = [];
    const carte = (titre: string, texte: string, ...bas: (HTMLElement | null)[]): void => void l.push(h('article', 'cadre-r alerte-r question-r', h('b', '', titre), h('p', '', insecables(texte)), ...bas));
    for (const e of v.enfants) if (e.aNommer) carte(e.adopte ? `${e.nom} arrive chez toi` : e.sexe === 'femme' ? 'Tu as une fille' : 'Tu as un fils', e.adopte ? 'Tu peux garder son prénom, ou lui en donner un autre.' : 'Choisis son prénom.', nommer(e.id, 'Son prénom', e.nom, () => prenomPropose(etat!, e.sexe, ++essai), (nom) => void agir((x) => renommer(x, e.id, nom), `Bienvenue, ${nom.trim()}.`)));
    for (const e of v.enfants) if (e.aChoisir) carte(`${e.nom} a ${ans(e.age)}`, `Que va-t-${e.sexe === 'femme' ? 'elle' : 'il'} apprendre ?${e.doue ? ` ${majuscule(e.sexe === 'femme' ? 'elle' : 'il')} est ${e.sexe === 'femme' ? 'douée' : 'doué'} pour le métier de ${e.doue}.` : ''}`, h('div', 'actions-r', bout(`choisir/${e.id}`, 'principal', 'Choisir son métier', () => aller({ genre: 'metier', id: e.id }))));
    if (v.adieu) carte(v.adieu.nom, `${v.adieu.phrase} ${v.adieu.lignes.join(' ')}`, h('div', 'actions-r', bout('adieu/page', 'plat-r', 'Sa page', () => aller({ genre: 'personne', id: v.adieu!.id })), v.adieu.aUnePierre || !o.poser ? null : bout('adieu/pierre', 'plat-r fort', 'Poser sa pierre', () => pierre(v.adieu!.id))));
    if (v.lettre) carte(`Le père ${v.lettre.famille} t’écrit`, `Il voudrait te présenter ${v.lettre.nom}, ${ans(v.lettre.age)}. Encore ${v.lettre.reste} jour${v.lettre.reste > 1 ? 's' : ''} pour répondre.`, h('div', 'actions-r', bout('lire-parti', 'principal', 'Lire la lettre', () => aller({ genre: 'lettre' }))));
    if (v.noces) carte(`Tes noces avec ${v.noces.nom}`, `${v.noces.reculees ? 'Il manquait de quoi nourrir tes invités. ' : ''}${v.noces.jours < 1 ? 'C’est aujourd’hui' : v.noces.jours === 1 ? 'C’est demain' : `Dans ${v.noces.jours} jours`}, à 15 h. Garde ${v.noces.invites} rations : une par invité.`, h('div', 'puces-r', ...v.noces.choix.map((n) => { const b = bout(`noces/${n}`, 'puce-r', `Dans ${n} jours`, () => void agir((x) => fixerNoces(x, n))); b.setAttribute('aria-pressed', String(v.noces!.jours === n)); return b; })));
    return l;
  }
  const pierre = (id: string): void => { if (agir((x) => voulezPierre(x, id))) o.poser!(PIERRE); };
  // ── L'arbre : ses parents, lui et sa moitié, ses enfants. Deux flèches remontent vers les aïeux.
  function arbre(v: VueLignee): HTMLElement {
    const a = lireArbre(etat!, aieul);
    if (!a) return h('div', '');
    const attend = new Set(v.enfants.filter((e) => e.aNommer || e.aChoisir).map((e) => e.id));
    const fleche = (d: number, dire: string, possible: boolean): HTMLElement => { const b = bout(`arbre/${dire}`, 'fleche-r', d < 0 ? '▲' : '▼', () => { aieul = a.rang + d; o.peindre(); }, !possible); b.setAttribute('aria-label', dire); return b; };
    return h('div', 'cadre-r arbre-r', a.sur > 1 ? h('div', 'generations-r', fleche(-1, 'Génération d’avant', a.rang > 1), h('span', '', `Génération ${a.rang} sur ${a.sur}`), fleche(1, 'Génération d’après', a.rang < a.sur)) : null,
      a.parents.length ? h('div', 'rang-arbre', ...a.parents.map((p) => tete(p))) : null, h('div', `rang-arbre${a.parents.length ? ' enfants' : ''}`, ...a.couple.map((p) => tete(p))),
      a.enfants.length ? h('div', 'rang-arbre enfants', ...a.enfants.map((e) => tete(e, attend.has(e.id)))) : null);
  }
  const enfant = (e: VueEnfant): HTMLElement => h('div', 'ligne-r', o.dessinGens(`enfant/${JSON.stringify(e.personne)}`, e), h('p', '', h('b', '', `${e.nom}, ${ans(e.age)}`), h('span', 'doux', insecables(`${e.quoi}.${e.doue && e.age >= 8 ? ` ${e.sexe === 'femme' ? 'Douée' : 'Doué'} : ${e.doue}.` : ''}`))), bout(`page/${e.id}`, 'voir', 'Sa page', () => aller({ genre: 'personne', id: e.id })));
  /** Quelqu'un qui te plaît : la barre et les trois gestes, avec la raison quand l'un d'eux attend. */
  function promis(p: VuePromis): HTMLElement {
    const plein = h('i', '');
    plein.style.width = `${p.barre}%`;
    const refus = !p.promener.possible ? p.promener.raison! : !p.demander.possible ? p.demander.raison! : p.demander.risque ? 'Tu peux demander, mais la réponse peut être non.' : '';
    return h('article', 'cadre-r personne-r', h('div', 'ligne-r', o.dessinGens('promis', p), h('p', '', h('b', '', p.nom), h('span', 'doux', insecables(`${ans(p.age)}, ${p.metier}. ${p.qui}. Aime ${p.aime}.`))), o.voir(`promis/${p.id}`, p.nom, p.ou)),
      h('p', 'mesure-r', h('span', '', p.humeur), h('span', 'jauge-r', plein)), refus ? h('p', 'doux', insecables(refus)) : null,
      o.peutAgir ? h('div', 'actions-r', bout(`promener/${p.id}`, 'plat-r', 'Se promener', () => void agir((x) => sePromener(x, p.id)), !p.promener.possible), bout(`offrir/${p.id}`, 'plat-r', 'Offrir', () => void agir((x) => offrirA(x, p.id)), !p.offrir.possible), bout(`demander/${p.id}`, 'plat-r fort', 'Demander', () => void agir((x) => demanderEnMariage(x, p.id)), !p.demander.possible)) : null,
      h('p', 'doux', insecables(p.offrir.possible ? `Offrir : ${p.offrir.dit}.` : p.offrir.dit)));
  }
  function projets(v: VueLignee): HTMLElement | null {
    if (!o.peutAgir) return null;
    const l: HTMLElement[] = [];
    const ligne = (cle: string, titre: string, texte: string, bouton: string, faire: () => void, possible: boolean): void => void l.push(h('div', 'ligne-r', h('p', '', h('b', '', titre), h('span', 'doux', insecables(texte))), bout(cle, 'voir', bouton, faire, !possible)));
    if (v.attendu) {
      if (v.attendu.annonce) l.push(h('div', 'ligne-r', h('p', '', h('b', '', 'Un enfant est attendu'), h('span', 'doux', insecables(`Il naîtra dans ${v.attendu.jours} jour${v.attendu.jours > 1 ? 's' : ''}. Un berceau se pose dans Construire, Meubler, Dormir.`)))));
      else ligne('ne-plus', 'Un enfant est souhaité', 'Il viendra dans un an environ. Le jeu te le dira 36 jours avant.', 'Changer d’avis', () => void agir(neplusSouhaiter), true);
    } else if (v.souhait) ligne('souhaiter', 'Souhaiter un enfant', v.souhait.raison ?? 'Une bouche de plus, et des bras plus tard. Il viendra dans un an environ.', 'Souhaiter', () => void agir(souhaiterUnEnfant), v.souhait.possible);
    if (v.toi.age >= 30 && !v.attendu) ligne('adopter', 'Adopter un enfant', v.adopter.raison ?? 'Un enfant de trois à onze ans, sans parents, arrive demain matin.', 'Adopter', () => void agir(adopter), v.adopter.possible);
    return l.length ? o.section('Un enfant', o.cadre('', l)) : null;
  }
  // ── L'héritier
  function suite(v: VueLignee): HTMLElement | null {
    if (!o.peutAgir || !(v.conjoint || v.enfants.length || v.proches.length)) return null;
    return o.section('Plus tard', o.cadre('', [h('div', 'ligne-r', h('p', '', h('b', '', 'Passer la main'), h('span', 'doux', insecables(`${v.heritage.choisi.nom} prendrait ta suite. ${v.heritage.phrase}`))), bout('heritier', 'voir', 'Voir', () => aller({ genre: 'heritier' })))]));
  }
  function heritier(v: VueLignee, sur: boolean): HTMLElement {
    const t = v.heritage;
    if (sur) return interieur(`Passer la main à ${t.choisi.nom} ?`, h('p', '', insecables('On ne revient pas en arrière. Tu joueras désormais avec lui ou elle, avec son âge et son métier.')),
      o.cadre('', ([['Ce qui passe', 'Les pièces, les maisons, les terres, les réserves, les bêtes, les gens, le rang, la réputation, les couleurs et les dettes.'], ['L’estime', 'Les deux tiers.'], ['Le savoir-faire', t.savoirs.length ? `Le sien. Ce que tu sais en maître (${t.savoirs.join(', ')}), il ou elle l’apprendra deux fois plus vite.` : 'Le sien.'], ['Toi', 'Tu restes à la maison, et tu aides un peu.']] as const).map(([a, b]) => h('div', 'ligne-r', h('p', '', h('b', '', a), h('span', 'doux', insecables(b)))))),
      h('div', 'actions-r', bout('heritier/non', 'plat-r', 'Pas encore', () => aller({ genre: 'heritier' })), bout('heritier/oui', 'principal', 'Passer la main', () => { if (agir(passerLaMain)) { ecran = { genre: 'tout' }; o.quitter(); } })));
    const NOTES = { enfant: '', apprenti: 'travaille chez toi ; tu l’adopterais', neveu: 'viendrait d’un autre pays' } as const;
    const autres = v.enfants.filter((e) => e.age >= 18 && e.id !== t.choisi.id);
    return interieur('Mon héritier', h('p', 'doux', insecables(`${t.phrase} Ton héritier garde tes terres, ton rang et ton nom, et les deux tiers de ton estime.`)),
      o.section('Qui te suivra ?', o.cadre('', t.liste.slice(0, 12).map((p) => {
        const choisi = p.id === t.choisi.id;
        return h('div', `ligne-r${choisi ? ' choisi-r' : ''}`, p.personne ? o.dessinGens(`heritier/${JSON.stringify(p.personne)}`, { id: p.id, nom: p.nom, personne: p.personne }) : null, h('p', '', h('b', '', p.genre === 'neveu' ? p.nom : `${p.nom}, ${ans(p.age)}`), h('span', 'doux', insecables([p.dans ? `adulte dans ${ans(p.dans)}` : p.metier, NOTES[p.genre]].filter(Boolean).join(', ')))),
          p.dans || choisi ? h('span', 'etat-r', choisi ? 'Choisi' : '') : bout(`heritier/${p.id}`, 'voir', 'Choisir', () => void agir((x) => choisirHeritier(x, p.id))));
      }))),
      autres.length ? o.section('Pour les autres', o.cadre('', autres.map((e) => h('div', 'ligne-r autre-r', h('p', '', h('b', '', e.nom), h('span', 'doux', insecables(`Reste aider, si tu ne changes rien. Une terre ici, ou un mariage ailleurs, te coûte ${t.dot} pièces.`))), h('div', 'actions-r', bout(`terre/${e.id}`, 'plat-r', 'Une terre', () => void agir((x) => donnerUneTerre(x, e.id))), bout(`dot/${e.id}`, 'plat-r', 'Une dot', () => void agir((x) => doter(x, e.id)))))))) : null,
      t.raison ? h('p', 'doux note-r', insecables(t.raison)) : null, h('div', 'actions-r', bout('heritier/passer', 'principal', `Passer la main à ${t.choisi.nom}`, () => aller({ genre: 'heritier', sur: true }), !!t.raison)));
  }
  // ── Les couleurs
  /** Le fanion, tel qu'il flottera : l'étoffe, son dessin, sa queue fendue. */
  function fanion(c: Couleurs, classe = 'fanion-r'): Element {
    const [a, b] = [TEINTES[c.a].teinte, TEINTES[c.b].teinte];
    const dedans = { uni: '', moities: `<path d="M40 0H80V100H40z" fill="${b}"/>`, bandes: `<path d="M0 16H80V34H0zM0 56H80V74H0z" fill="${b}"/>`, croix: `<path d="M32 0H48V100H32zM0 28H80V44H0z" fill="${b}"/>` }[c.dessin];
    const e = h('span', classe);
    e.innerHTML = `<svg viewBox="-3 -3 86 106" aria-hidden="true"><clipPath id="etoffe-r"><path d="M0 0H80V100L40 80L0 100z"/></clipPath><g clip-path="url(#etoffe-r)"><path d="M0 0H80V100H0z" fill="${a}"/>${dedans}</g><path d="M0 0H80V100L40 80L0 100z" fill="none" stroke="#2a1a16" stroke-width="3"/></svg>`;
    return e;
  }
  function couleurs(c: Couleurs): HTMLElement {
    const mettre = (x: Partial<Couleurs>): void => aller({ genre: 'couleurs', c: { ...c, ...x } });
    const pots = (cle: 'a' | 'b', titre: string): HTMLElement => o.section(titre, h('div', 'cadre-r pots-r', ...(Object.keys(TEINTES) as Teinte[]).map((id) => {
      const b = bouton('pot-r', () => mettre({ [cle]: id }), h('i', ''));
      b.dataset.cle = `couleur/${cle}/${id}`;
      (b.firstChild as HTMLElement).style.background = TEINTES[id].teinte;
      b.setAttribute('aria-label', TEINTES[id].nom);
      b.setAttribute('aria-pressed', String(c[cle] === id));
      return b;
    })));
    return interieur('Mes couleurs', h('div', 'essai-fanion', fanion(c)), h('p', 'doux note-r', 'Sur ton fanion, à tes portes et sur l’habit de tes gens.'),
      h('div', 'segments choix-r', ...(Object.keys(DESSINS_FANION) as DessinFanion[]).map((d) => { const b = bout(`dessin/${d}`, '', DESSINS_FANION[d], () => mettre({ dessin: d })); b.setAttribute('aria-pressed', String(c.dessin === d)); return b; })),
      pots('a', 'Première couleur'), c.dessin === 'uni' ? null : pots('b', 'Seconde couleur'), h('div', 'actions-r', bout('couleurs/oui', 'principal', 'Prendre ces couleurs', () => { if (agir((x) => choisirCouleurs(x, c))) aller({ genre: 'tout' }); })));
  }
  const mesCouleurs = (v: VueLignee): HTMLElement | null => (!o.peutAgir ? null : o.section('Tes couleurs', o.cadre('', [h('div', 'ligne-r', v.couleurs.choix ? fanion(v.couleurs.choix, 'petit-fanion') as HTMLElement : null, h('p', '', h('b', '', v.couleurs.choix ? `${TEINTES[v.couleurs.choix.a].nom} et ${TEINTES[v.couleurs.choix.b].nom.toLowerCase()}` : 'Pas encore choisies'), h('span', 'doux', insecables(v.couleurs.raison ?? 'Sur ton fanion, à tes portes et sur l’habit de tes gens.'))), bout('couleurs', 'voir', v.couleurs.choix ? 'Changer' : 'Choisir', () => aller({ genre: 'couleurs', c: v.couleurs.choix ?? { a: 'rouge', b: 'or', dessin: 'moities' } }), !!v.couleurs.raison))])));
  function tout(v: VueLignee): HTMLElement {
    const connus = v.promis.filter((p) => p.connu);
    const autres = v.promis.filter((p) => !p.connu);
    return h('div', '', ...questions(v), v.invite ? h('p', 'doux note-r', v.invite.phrase) : null,
      h('section', '', h('div', 'titre-r', h('h2', '', v.maison ?? 'Ma famille')), arbre(v)),
      v.enfants.length ? o.section('Tes enfants', o.cadre('', v.enfants.map(enfant))) : null, v.proches.length ? o.section('Sous ton toit', o.cadre('', v.proches.map(enfant))) : null, projets(v), suite(v), mesCouleurs(v),
      v.toi.libre && !v.noces ? o.section('Qui te plaît ?', v.promis.length ? h('div', 'fiches-r', ...[...connus, ...autres].slice(0, 8).map(promis)) : o.vide('Personne de libre près de chez toi pour le moment. Engage quelqu’un, attends que les enfants des familles grandissent, ou une lettre, quand tu seras paysan libre.')) : null,
      o.peutAgir ? o.section('Le nom de ta maison', nommer('maison', 'Le nom de ta maison', v.maison?.replace(/^Maison (de |d’)/, '') ?? '', () => nomDeMaisonPropose(etat!, ++essai), (nom) => void agir((x) => nommerMaison(x, nom), 'Ta maison a un nom.'))) : null);
  }

  // ── Les écrans intérieurs
  const interieur = (titre: string, ...corps: (HTMLElement | null)[]): HTMLElement => h('div', 'une-r ecran-r', bout('retour-famille', 'retour-r', 'Ma famille', () => aller({ genre: 'tout' })), h('h2', '', titre), ...corps);
  function page(v: VueLignee, id: string): HTMLElement | null {
    const e = [...v.enfants, ...v.proches].find((x) => x.id === id);
    if (!e && id !== ID_JOUEUR && v.conjoint?.id !== id) return absent(id);
    const p = id === ID_JOUEUR ? v.toi : v.conjoint?.id === id ? v.conjoint : e;
    if (!p) return null;
    const mien = v.enfants.some((x) => x.id === id);
    const parents = mien ? [v.toi, ...(v.conjoint ? [v.conjoint] : [])].map((x) => (x.id === ID_JOUEUR ? 'toi' : x.nom)).join(' et ') : '';
    const lignes = (lireChronique(etat!)?.maison ?? []).filter((l) => l.qui.includes(id) || (id === ID_JOUEUR && /^(Tu |Te |Ta |Ton )/.test(l.texte)));
    const qui = e ? e.quoi : id === ID_JOUEUR ? (v.conjoint ? `Marié${v.toi.sexe === 'femme' ? 'e' : ''} à ${v.conjoint.nom}` : v.toi.sexe === 'femme' ? 'Pas encore mariée' : 'Pas encore marié') : `${majuscule(v.conjoint!.metier)}, ton conjoint`;
    return interieur(id === ID_JOUEUR ? 'Toi' : p.nom,
      h('article', 'cadre-r personne-r', h('div', 'ligne-r', o.dessinGens(`page/${JSON.stringify(p.personne)}`, p), h('p', '', h('b', '', ans(p.age)), h('span', 'doux', insecables(`${qui}.`))), 'ou' in p && p.ou ? o.voir(`page/${id}`, p.nom, p.ou) : null),
        e && mien ? h('p', 'doux', insecables(`${e.adopte ? `Adopté${e.sexe === 'femme' ? 'e' : ''} par` : `Enfant de`} ${parents}.${e.doue && e.age >= 8 ? ` ${e.sexe === 'femme' ? 'Douée' : 'Doué'} pour le métier de ${e.doue}.` : ''}`)) : null,
        e?.savoir !== undefined ? ((): HTMLElement => { const i = h('i', ''); i.style.width = `${Math.round(e.savoir! * 100)}%`; return h('p', 'mesure-r', h('span', '', e.sexe === 'femme' ? 'Ce qu’elle sait déjà' : 'Ce qu’il sait déjà'), h('span', 'jauge-r', i)); })() : null,
        e && e.age >= 12 && e.age < 18 && o.peutAgir ? h('div', 'actions-r', bout(`changer/${id}`, 'plat-r', e.apprend ? 'Changer de métier' : 'Choisir son métier', () => aller({ genre: 'metier', id }))) : null),
      o.peutAgir ? o.section(id === ID_JOUEUR ? 'Ton prénom' : 'Son prénom', nommer(id, 'Prénom', p.nom, () => prenomPropose(etat!, p.sexe, ++essai), (nom) => void agir((x) => renommer(x, id, nom), 'C’est noté.'))) : null,
      id === ID_JOUEUR && v.toi.libre && o.peutAgir ? o.section('Homme ou femme', h('div', 'segments choix-r', ...(['homme', 'femme'] as const).map((s) => { const b = bout(`sexe/${s}`, '', majuscule(s), () => void agir((x) => choisirSexe(x, s))); b.setAttribute('aria-pressed', String(v.toi.sexe === s)); return b; }))) : null,
      o.section('Dans la chronique', lignes.length ? o.cadre('chronique-r', lignes.slice(-12).map((l) => h('div', 'ligne-r', h('b', 'an-r', `An ${l.an}`), h('p', '', l.texte)))) : o.vide('Rien encore.')));
  }
  /** La page de quelqu'un qui n'est plus dans la maison. */
  function absent(id: string): HTMLElement | null {
    const a = lireAncien(etat!, id);
    if (!a) return null;
    const lignes = (lireChronique(etat!)?.maison ?? []).filter((l) => l.qui.includes(id));
    return interieur(a.nom, h('article', 'cadre-r personne-r', h('div', 'ligne-r', o.dessinGens(`ancien/${a.id}`, a), h('p', '', h('b', '', a.sort === 'mort' ? `Vécut ${ans(a.age)}` : ans(a.age)), h('span', 'doux', insecables(a.phrase)))), ...a.lignes.map((l) => h('p', 'doux', insecables(l))),
      a.sort === 'mort' && !a.aUnePierre && o.poser && o.peutAgir ? h('div', 'actions-r', bout(`pierre/${id}`, 'plat-r fort', 'Poser sa pierre', () => pierre(id))) : null),
      o.section('Dans la chronique', lignes.length ? o.cadre('chronique-r', lignes.slice(-12).map((l) => h('div', 'ligne-r', h('b', 'an-r', `An ${l.an}`), h('p', '', insecables(l.texte))))) : o.vide('Rien de plus.')));
  }
  function lettre(v: VueLignee): HTMLElement | null {
    const l = v.lettre;
    if (!l) return null;
    return interieur('Une lettre pour toi', h('div', 'cadre-r lettre-famille', ...l.texte.map((t, i) => h('p', i === l.texte.length - 1 ? 'signature-r' : '', insecables(t)))),
      h('div', 'actions-r', bout('parti/non', 'plat-r', 'Refuser', () => { if (agir((x) => repondreAuParti(x, false))) aller({ genre: 'tout' }); }), bout('parti/plus-tard', 'plat-r', 'Plus tard', () => aller({ genre: 'tout' })), bout('parti/oui', 'principal', `Inviter ${l.nom}`, () => { if (agir((x) => repondreAuParti(x, true))) aller({ genre: 'tout' }); })));
  }
  function metier(v: VueLignee, id: string): HTMLElement | null {
    const e = [...v.enfants, ...v.proches].find((x) => x.id === id);
    if (!e) return null;
    const choisir = (m: IdMetier): void => { if (agir((x) => choisirMetierEnfant(x, id, m))) aller({ genre: 'tout' }); };
    return interieur(`Le métier de ${e.nom}`, h('p', 'doux', insecables('Avec quelqu’un chez toi qui connaît bien ce métier, l’apprentissage est meilleur. On peut changer plus tard : tout est alors à reprendre.')),
      h('div', 'puces-r', ...v.metiers.map((m) => { const b = bout(`metier/${m.id}`, 'puce-r', `${m.nom}${e.doue && m.nom.toLowerCase() === e.doue ? ' (doué)' : ''}`, () => choisir(m.id)); b.setAttribute('aria-pressed', String(e.apprend === m.id)); return b; })));
  }
  return {
    lire(e) { etat = e; return [(vue = lireLignee(e)), ecran.genre === 'personne' ? [lireChronique(e)?.maison.length, lireAncien(e, ecran.id)] : 0, lireArbre(e, aieul)]; },
    corps() {
      if (!vue) return o.vide('Ta famille commence sur la carte.');
      const dedans = ecran.genre === 'personne' ? page(vue, ecran.id) : ecran.genre === 'lettre' ? lettre(vue) : ecran.genre === 'metier' ? metier(vue, ecran.id) : ecran.genre === 'heritier' ? heritier(vue, !!ecran.sur) : ecran.genre === 'couleurs' ? couleurs(ecran.c) : null;
      if (!dedans) ecran = { genre: 'tout' };
      return dedans ?? tout(vue);
    },
    reculer() { if (ecran.genre === 'tout') return false; aller({ genre: 'tout' }); return true; },
    ouvrir(sujet) { ecran = sujet?.ecran === 'personne' ? { genre: 'personne', id: sujet.id } : sujet?.ecran === 'heritier' ? { genre: 'heritier' } : { genre: 'tout' }; aieul = undefined; saisies.clear(); },
  };
}
