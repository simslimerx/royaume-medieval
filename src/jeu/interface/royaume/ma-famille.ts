import { de } from '../../../economie/elision';
import { type IdMetier, METIERS } from '../../../donnees/metiers';
import { SAVOIR } from '../../../simulation/donnees/lignee';
import { bouton, h, presser } from '../dom';
import {
  ID_JOUEUR, LONGUEUR_NOM, type Couleurs, DESSINS_FANION, type DessinFanion, TEINTES, type Teinte, choisirCouleurs, type VueAncien, type VueEnfant, type VueLignee, type VuePromis, adopter, choisirMetierEnfant, choisirSexe, choisirVinDesNoces, demanderEnMariage, fixerNoces, lireChronique, lireLignee, PIERRE, choisirHeritier, donnerUneTerre, doter, lireAncien, lireArbre, passerLaMain, voulezPierre, neplusSouhaiter, nomDeMaisonPropose, nommerMaison, offrirA, prenomPropose, renommer, repondreAuParti, sePromener, souhaiterUnEnfant,
} from '../lectures';
import { insecables } from '../mode';
import type { EtatJeu } from '../../contrat';
import { ligneDuVin } from './fete';
import type { Outils, Rubrique, SujetGens } from './outils';
import { creerQui } from './qui';
import type { RangeeStandard } from './standard';

/** La page « Ma famille » : ce qui attend ta réponse, l'arbre et la fiche de chacun dessous, puis ta maison. Quatre pages intérieures : un métier, l'héritier, les couleurs, la lettre d'un père. */
const ans = (n: number): string => (n < 1 ? 'moins d’un an' : `${n} an${n > 1 ? 's' : ''}`);
const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
const enPhrase = (t: string): string => t.charAt(0).toLowerCase() + t.slice(1);
const sansPoint = (t: string): string => t.replace(/\.$/, '');
const jours = (n: number): string => `${n} jour${n > 1 ? 's' : ''}`;
type Ecran = { genre: 'tout' } | { genre: 'lettre' } | { genre: 'metier'; id: string } | { genre: 'heritier'; sur?: boolean } | { genre: 'couleurs'; c: Couleurs };
const FICHE = 'mienne-fiche';
const GESTE = 'mienne-geste';

export function creerMaFamille(o: Outils): Rubrique {
  const { std } = o;
  const qui = creerQui(o);
  let vue: VueLignee | null = null;
  let etat: EtatJeu | null = null;
  let ecran: Ecran = { genre: 'tout' };
  /** Les couleurs demandées à l'ouverture, avant d'avoir lu celles d'aujourd'hui. */
  let voulu: SujetGens | undefined;
  let essai = 0;
  /** Rang de l'aïeul que montre l'arbre ; absent : toi. */
  let aieul: number | undefined;
  const aller = (e: Ecran): void => { ecran = e; o.peindre(); const c = document.querySelector?.('.royaume .contenu'); if (c) c.scrollTop = 0; };
  const grand = (cle: string, texte: string, faire: () => void, inactif = false): HTMLButtonElement => {
    const b = bouton('principal grand-r', faire, texte);
    b.dataset.cle = cle;
    b.disabled = inactif;
    return b;
  };
  /** Un petit bouton de la largeur de son texte. */
  const large = (b: HTMLButtonElement): HTMLButtonElement => { b.classList.add('auto-r'); return b; };
  const agir = (f: Parameters<Outils['agir']>[0], dit?: string): boolean => !!o.agir(f, dit)?.ok;
  const il = (x: { sexe: string }): string => (x.sexe === 'femme' ? 'elle' : 'il');
  const note = (t: string): HTMLElement => h('p', 'doux note-r', insecables(t));
  const image = (ou: string, p: { id: string; nom: string; personne: VueEnfant['personne'] }): Element => o.dessinGens(`${ou}/${JSON.stringify(p.personne)}`, p);
  /** Ouvre la fiche de quelqu'un, et l'amène sous les yeux. */
  const montrer = (id: string): void => { if (std.plis.choisi(FICHE) !== id) std.plis.choisir(FICHE, id); aller({ genre: 'tout' }); qui.amener(`tete/${id}`); };

  // ── Ce qui attend une réponse
  function questions(v: VueLignee): HTMLElement[] {
    const l: HTMLElement[] = [];
    const ajouter = (ligne: HTMLElement, ...bas: (HTMLElement | null)[]): void => void l.push(h('div', 'candidat-std', ligne, ...bas));
    const [forces, reste] = v.heritage.phrase.split('. ');
    if (/^Tes forces baissent/.test(forces!)) ajouter(std.ligne({ dessin: image('a-faire', v.toi), titre: forces!, sous: sansPoint(reste!), mal: true, boutons: [std.bouton({ texte: 'Voir', cle: 'a-faire/heritier', dit: 'Voir qui te suivra', clair: true, faire: () => aller({ genre: 'heritier' }) })] }));
    for (const e of v.enfants) if (e.aNommer) ajouter(std.ligne({ dessin: image('a-faire', e), titre: e.adopte ? `${e.nom} arrive chez toi` : e.sexe === 'femme' ? 'Tu as une fille' : 'Tu as un fils', mal: true, sous: e.adopte ? 'Garde son prénom, ou change-le' : 'Choisis son prénom' }),
      o.peutAgir ? qui.nommer({ cle: `question/${e.id}`, dit: 'Son prénom', actuel: e.nom, max: LONGUEUR_NOM, hasard: () => prenomPropose(etat!, e.sexe, ++essai), garder: (nom) => void agir((x) => renommer(x, e.id, nom), `Bienvenue, ${nom.trim()}.`) }) : null);
    for (const e of v.enfants) if (e.aChoisir) ajouter(std.ligne({ dessin: image('a-faire', e), titre: `${e.nom} a ${ans(e.age)}`, mal: true, sous: `Que va-t-${il(e)} apprendre ?${e.doue ? ` ${majuscule(il(e))} est ${e.sexe === 'femme' ? 'douée' : 'doué'} : ${e.doue}` : ''}`,
      boutons: [o.peutAgir ? std.bouton({ texte: 'Choisir', cle: `choisir/${e.id}`, dit: `Choisir le métier ${de(e.nom)}`, faire: () => aller({ genre: 'metier', id: e.id }) }) : null] }));
    if (v.lettre) ajouter(std.ligne({ dessin: null, titre: `Le père ${v.lettre.famille} t’écrit`, mal: true, sous: { court: `Pour te présenter ${v.lettre.nom}, encore ${jours(v.lettre.reste)}`, entier: `Il voudrait te présenter ${v.lettre.nom}, ${ans(v.lettre.age)}. Encore ${jours(v.lettre.reste)} pour répondre.` }, boutons: [std.bouton({ texte: 'Lire', cle: 'lire-parti', dit: 'Lire la lettre', faire: () => aller({ genre: 'lettre' }) })] }));
    const { noces, adieu } = v;
    if (noces) ajouter(std.ligne({ titre: `Tes noces avec ${noces.nom}`, mal: noces.reculees, sous: `${noces.jours < 1 ? 'Aujourd’hui' : noces.jours === 1 ? 'Demain' : `Dans ${jours(noces.jours)}`}, à 15 h. Garde ${noces.invites} rations, une par invité`, ...(noces.reculees && { note: 'Il manquait de quoi nourrir tes invités' }) }),
      o.peutAgir ? h('div', 'puces-r', ...noces.choix.map((n) => { const b = bouton('puce-r', () => void agir((x) => fixerNoces(x, n)), `Dans ${jours(n)}`); b.dataset.cle = `noces/${n}`; presser(b, noces.jours === n); return b; })) : null,
      ...(o.peutAgir && noces.vin ? ligneDuVin(noces.vin, 'noces', (x) => void agir((e) => choisirVinDesNoces(e, x)), true) : []));
    if (adieu) ajouter(std.ligne({ dessin: image('a-faire', adieu), titre: adieu.nom, sous: { court: adieu.phrase, entier: [adieu.phrase, ...adieu.lignes].join(' ') } }), h('div', 'offre-std', std.bouton({ texte: 'Sa fiche', cle: 'adieu/page', dit: `La fiche ${de(adieu.nom)}`, clair: true, faire: () => montrer(adieu.id) }), poserPierre(adieu, 'adieu/pierre')));
    return l;
  }
  const poserPierre = (a: VueAncien, cle: string): HTMLElement | null => (a.sort !== 'mort' || a.aUnePierre || !o.poser || !o.peutAgir ? null : large(std.bouton({ texte: 'Poser sa pierre', cle, dit: `Poser la pierre ${de(a.nom)}`, faire: () => { if (agir((x) => voulezPierre(x, a.id))) o.poser!(PIERRE); } })));

  // ── L'arbre : ses parents, lui et sa moitié, ses enfants, ceux qui vivent sous son toit. Deux flèches remontent vers les aïeux.
  function arbre(v: VueLignee): HTMLElement {
    const a = lireArbre(etat!, aieul);
    if (!a) return h('div', '');
    const attend = new Set(v.enfants.filter((e) => e.aNommer || e.aChoisir).map((e) => e.id));
    const fleche = (d: number, dire: string, possible: boolean): HTMLElement => { const b = bouton('fleche-r', () => { aieul = a.rang + d; o.peindre(); }, d < 0 ? '▲' : '▼'); b.dataset.cle = `arbre/${dire}`; b.disabled = !possible; b.setAttribute('aria-label', dire); return b; };
    const tete = (p: { id: string; nom: string; age: number; personne: VueEnfant['personne']; parti?: boolean }): HTMLElement => {
      const [cle, ouvert, question] = [`tete/${p.id}`, std.plis.choisi(FICHE) === p.id, attend.has(p.id)];
      const b = bouton(`tete-std${question ? ' attend' : ''}${p.parti ? ' parti' : ''}`, () => qui.surPlace(cle, () => { std.plis.choisir(FICHE, p.id); const g = std.plis.choisi(GESTE); if (g) std.plis.choisir(GESTE, g); }), h('span', 'image-std', image('arbre', p)), h('b', '', p.id === ID_JOUEUR ? 'Toi' : p.nom), h('span', 'doux', p.age < 1 ? 'bébé' : ans(p.age)));
      b.dataset.cle = cle;
      b.setAttribute('aria-label', `${p.id === ID_JOUEUR ? 'Toi' : p.nom}, ${ans(p.age)}${question ? ', attend une réponse' : ''}`);
      b.setAttribute('aria-expanded', String(ouvert));
      return b;
    };
    const la = new Set([...a.parents, ...a.couple, ...a.enfants].map((p) => p.id));
    // Celui que l'arbre montre déjà n'y est pas deux fois.
    const proches = v.proches.filter((p) => !la.has(p.id));
    return h('div', 'cadre-r arbre-std', a.sur > 1 ? h('div', 'generations-r', fleche(-1, 'Génération d’avant', a.rang > 1), h('span', '', `Génération ${a.rang} sur ${a.sur}`), fleche(1, 'Génération d’après', a.rang < a.sur)) : null,
      ...[a.parents, a.couple, a.enfants].filter((l) => l.length).map((l) => h('div', 'fratrie-std', ...l.map(tete))),
      ...(proches.length ? [h('div', 'fratrie-std', h('p', 'doux', 'Sous ton toit'), ...proches.map(tete))] : []));
  }

  // ── La fiche de quelqu'un, sous l'arbre
  const chronique = (id: string): HTMLElement[] => (lireChronique(etat!)?.maison ?? []).filter((l) => l.qui.includes(id) || (id === ID_JOUEUR && /^(Tu |Te |Ta |Ton )/.test(l.texte))).slice(-12).map((l) => h('div', 'an-std', h('b', '', `An ${l.an}`), h('p', '', insecables(l.texte))));
  /** Un bouton qui ouvre quelque chose sous la rangée ; l'un referme l'autre. */
  const pousser = (quoi: 'prenom' | 'chronique', id: string, nom: string): HTMLElement => {
    const cle = `${quoi}/${id}`;
    return std.bouton({ texte: quoi === 'prenom' ? 'Prénom' : 'Chronique', cle, dit: quoi === 'prenom' ? `Changer le prénom : ${nom}` : `Ce qu’en dit la chronique : ${nom}`, clair: true, ouvert: std.plis.choisi(GESTE) === cle, faire() { std.plis.choisir(GESTE, cle); o.peindre(); } });
  };
  /** L'arbre garde celui ou celle qu'on a perdu : « pas encore marié » serait faux. */
  const seulOuVeuf = (v: VueLignee): string => {
    const femme = v.toi.sexe === 'femme';
    const perdu = lireArbre(etat!)?.couple.find((p) => p.id !== ID_JOUEUR && p.parti);
    return perdu ? `${femme ? 'veuve' : 'veuf'} ${de(perdu.nom)}` : femme ? 'pas encore mariée' : 'pas encore marié';
  };
  function fiche(v: VueLignee, id: string): HTMLElement | null {
    const lignes = chronique(id);
    const raconte = lignes.length ? pousser('chronique', id, '') : null;
    const sousGestes = (): HTMLElement | null => (std.plis.choisi(GESTE) === `chronique/${id}` && lignes.length ? h('div', 'sous-gestes', ...lignes) : null);
    const e = [...v.enfants, ...v.proches].find((x) => x.id === id);
    const p = id === ID_JOUEUR ? v.toi : v.conjoint?.id === id ? v.conjoint : e;
    if (!p) {
      const a = lireAncien(etat!, id);
      if (!a) return null;
      return h('div', 'cadre-r fiche-std seule-std', h('h3', '', a.nom), h('p', '', insecables(`${a.sort === 'mort' ? 'Vécut ' : ''}${ans(a.age)}. ${a.phrase}`)), ...a.lignes.map((l) => h('p', 'doux', insecables(l))), qui.gestes(poserPierre(a, `pierre/${id}`), raconte), sousGestes());
    }
    const mien = v.enfants.some((x) => x.id === id);
    const parents = [v.toi, ...(v.conjoint ? [v.conjoint] : [])].map((x) => (x.id === ID_JOUEUR ? 'toi' : x.nom)).join(' et ');
    const quoi = e ? (e.aChoisir ? 'attend un métier' : enPhrase(e.quoi)) : id === ID_JOUEUR ? (v.conjoint ? `marié${v.toi.sexe === 'femme' ? 'e' : ''} à ${v.conjoint.nom}` : seulOuVeuf(v)) : `${v.conjoint!.metier}, ton conjoint`;
    const phrase = [majuscule(ans(p.age)), quoi, ...(e && mien ? [e.adopte ? `adopté${e.sexe === 'femme' ? 'e' : ''} par ${parents}` : `enfant ${de(parents)}`] : [])].join(', ');
    const nommer = std.plis.choisi(GESTE) === `prenom/${id}` && o.peutAgir;
    return h('div', 'cadre-r fiche-std seule-std', h('h3', '', id === ID_JOUEUR ? (v.toi.nom === 'Toi' ? 'Toi' : `${v.toi.nom} (toi)`) : p.nom), h('p', '', insecables(phrase)),
      e?.doue && e.age >= 8 ? h('p', 'doux', insecables(`${e.sexe === 'femme' ? 'Douée' : 'Doué'} pour le métier ${de(e.doue)}`)) : null,
      e?.savoir !== undefined ? h('div', 'bonheur-std', h('p', '', h('span', 'doux', e.sexe === 'femme' ? 'Ce qu’elle sait déjà' : 'Ce qu’il sait déjà')), std.jauge(e.savoir)) : null,
      qui.gestes(e && e.age >= 12 && e.age < 18 && o.peutAgir ? std.bouton({ texte: 'Métier', cle: `changer/${id}`, dit: e.apprend ? `Changer le métier ${de(e.nom)}` : `Choisir le métier ${de(e.nom)}`, clair: !!e.apprend, faire: () => aller({ genre: 'metier', id }) }) : null,
        o.peutAgir ? pousser('prenom', id, p.nom) : null, raconte, 'ou' in p && p.ou ? std.voir(`page/${id}`, p.nom, p.ou) : null),
      nommer ? h('div', 'sous-gestes', qui.nommer({ cle: id, dit: id === ID_JOUEUR ? 'Ton prénom' : 'Son prénom', actuel: p.nom, max: LONGUEUR_NOM, hasard: () => prenomPropose(etat!, p.sexe, ++essai), garder: (nom) => { if (agir((x) => renommer(x, id, nom), 'C’est noté.') && std.plis.choisi(GESTE) === `prenom/${id}`) std.plis.choisir(GESTE, `prenom/${id}`); } })) : sousGestes(),
      id === ID_JOUEUR && v.toi.libre && o.peutAgir ? segments('sexe', 'Homme ou femme', (['homme', 'femme'] as const).map((x) => [x, majuscule(x)] as const), v.toi.sexe, (x) => void agir((y) => choisirSexe(y, x))) : null);
  }
  const segments = <T extends string>(cle: string, titre: string, choix: readonly (readonly [T, string])[], actuel: string, choisir: (v: T) => void): HTMLElement => {
    const s = h('div', 'segments choix-r', ...choix.map(([v, texte]) => { const b = bouton('', () => choisir(v), texte); b.dataset.cle = `${cle}/${v}`; presser(b, v === actuel); return b; }));
    s.setAttribute('role', 'group');
    s.setAttribute('aria-label', titre);
    return s;
  };

  // ── Ta maison
  /** Quelqu'un qui te plaît : la barre et les trois gestes, avec la raison quand l'un d'eux attend. */
  function promis(p: VuePromis): HTMLElement {
    const refus = !p.promener.possible ? p.promener.raison! : !p.demander.possible ? p.demander.raison! : p.demander.risque ? 'Tu peux demander, mais la réponse peut être non.' : '';
    const demande = std.demanderOui({ question: `Demander ${p.nom} en mariage ?`, sous: p.demander.risque ? 'Vous vous connaissez encore peu : la réponse peut être non, et il faudra attendre douze jours.' : 'Vous vous plaisez beaucoup.', sansRetour: true,
      bouton: { texte: 'Demander', cle: `demander/${p.id}`, dit: `Demander : ${p.nom}`, inactif: !p.demander.possible, faire: () => void agir((x) => demanderEnMariage(x, p.id)) } });
    const geste = (cle: string, texte: string, clair: boolean, possible: boolean, faire: () => void): HTMLElement => large(std.bouton({ texte, cle: `${cle}/${p.id}`, dit: `${texte} : ${p.nom}`, clair, inactif: !possible, faire }));
    return h('div', 'candidat-std', std.ligne({ dessin: image('promis', p), titre: `${p.nom}, ${ans(p.age)}`, sous: `${majuscule(p.metier)}. ${p.qui}. Aime ${p.aime}`, boutons: [std.voir(`promis/${p.id}`, p.nom, p.ou)] }),
      h('div', 'bonheur-std', h('p', '', h('span', 'doux', p.humeur)), std.jauge(p.barre / 100)),
      o.peutAgir ? qui.gestes(geste('promener', 'Se promener', true, p.promener.possible, () => void agir((x) => sePromener(x, p.id))), geste('offrir', 'Offrir', true, p.offrir.possible, () => void agir((x) => offrirA(x, p.id))), large(demande.bouton)) : null,
      ...demande.question,
      refus ? h('p', 'doux', insecables(refus)) : null, h('p', 'doux', insecables(p.offrir.possible ? `Offrir : ${p.offrir.dit}.` : p.offrir.dit)));
  }
  function taMaison(v: VueLignee): HTMLElement | null {
    const l: HTMLElement[] = [];
    const ajouter = (cle: string, titre: string, sous: Parameters<typeof std.ligne>[0]['sous'], texte: string, faire: () => void, possible = true, dessin?: Element): void => void l.push(std.ligne({ titre, sous: sous!, ...(dessin && { dessin }), boutons: [o.peutAgir ? std.bouton({ texte, cle, dit: `${texte} : ${enPhrase(titre)}`, clair: true, inactif: !possible, faire }) : null] }));
    if (v.invite) l.push(std.ligne({ titre: v.invite.nom, sous: sansPoint(v.invite.phrase).replace(`${v.invite.nom} `, '').replace(/^./, (t) => t.toUpperCase()) }));
    if (v.attendu?.annonce) l.push(std.ligne({ titre: 'Un enfant est attendu', sous: { court: `Il naîtra dans ${jours(v.attendu.jours)}`, entier: `Il naîtra dans ${jours(v.attendu.jours)}. Un berceau se pose dans Construire, Dormir.` } }));
    else if (v.attendu) ajouter('ne-plus', 'Un enfant est souhaité', { court: 'Il viendra dans un an environ', entier: 'Il viendra dans un an environ. Le jeu te le dira 36 jours avant.' }, 'Changer', () => void agir(neplusSouhaiter));
    else if (v.souhait) ajouter('souhaiter', 'Souhaiter un enfant', v.souhait.raison ? sansPoint(v.souhait.raison) : { court: 'Une bouche de plus, et des bras plus tard', entier: 'Une bouche de plus, et des bras plus tard. Il viendra dans un an environ.' }, 'Souhaiter', () => void agir(souhaiterUnEnfant), v.souhait.possible);
    if (v.toi.age >= 30 && !v.attendu) {
      const demande = std.demanderOui({ question: 'Adopter un enfant ?', sous: 'Il arrive demain matin, et reste chez toi', sansRetour: true, bouton: { texte: 'Adopter', cle: 'adopter', dit: 'Adopter : un enfant', clair: true, inactif: !v.adopter.possible, faire: () => void agir(adopter) } });
      l.push(std.ligne({ titre: 'Adopter un enfant', sous: v.adopter.raison ? sansPoint(v.adopter.raison) : { court: 'De trois à onze ans, il arrive demain matin', entier: 'Un enfant de trois à onze ans, sans parents, arrive demain matin.' }, boutons: [o.peutAgir ? demande.bouton : null] }), ...demande.question);
    }
    if (v.conjoint || v.enfants.length || v.proches.length) {
      const [suivre, dit] = [`${v.heritage.choisi.nom} te suivrait`, `${v.heritage.choisi.nom} prendrait ta suite. ${v.heritage.phrase}`];
      ajouter('heritier', 'Passer la main', /^Rien ne presse/.test(v.heritage.phrase) ? { court: suivre, entier: dit } : `${suivre}. ${sansPoint(v.heritage.phrase)}`, 'Voir', () => aller({ genre: 'heritier' }));
    }
    const { choix, raison } = v.couleurs;
    ajouter('couleurs', 'Tes couleurs', raison && !choix ? sansPoint(raison) : choix ? `${TEINTES[choix.a].nom}${choix.dessin === 'uni' ? '' : ` et ${TEINTES[choix.b].nom.toLowerCase()}`}` : 'Pas encore choisies', choix ? 'Changer' : 'Choisir', () => aller(mesCouleurs(v)), !raison, choix && fanion(choix, 'petit-fanion'));
    if (!o.peutAgir) return std.section('Ta maison', l);
    const rangees: RangeeStandard[] = [{ cle: 'nom-maison', titre: 'Nom de ta famille', droite: v.maison ?? 'Pas encore', dedans: () => [qui.nommer({ cle: 'maison', dit: 'Le nom de ta famille', actuel: v.maison?.replace(/^Maison (de |d’)/, '') ?? '', max: LONGUEUR_NOM, hasard: () => nomDeMaisonPropose(etat!, ++essai), garder: (nom) => void agir((x) => nommerMaison(x, nom), 'Ta famille a un nom.') })] }];
    if (v.toi.libre && !v.noces) {
      const tries = [...v.promis.filter((p) => p.connu), ...v.promis.filter((p) => !p.connu)].slice(0, 8);
      rangees.push({ cle: 'qui-te-plait', titre: 'Qui te plaît ?', droite: tries.length ? String(tries.length) : 'Personne pour le moment', dedans: () => (tries.length ? tries.map(promis) : [std.ligne({ titre: 'Personne de libre près de chez toi', sous: { court: 'Engage quelqu’un, ou attends une lettre', entier: 'Engage quelqu’un, attends que les enfants des familles grandissent, ou une lettre, quand tu seras paysan libre.' } })]) });
    }
    const cadre = std.rangees(rangees);
    cadre.prepend(...l);
    return h('section', '', h('h2', '', 'Ta maison'), cadre);
  }
  function tout(v: VueLignee): HTMLElement {
    const ouverte = std.plis.choisi(FICHE);
    return std.page('mienne-r', std.aFaire(questions(v)), std.colonnes([h('section', '', h('h2', '', v.maison ?? 'Ma famille'), arbre(v), ouverte ? fiche(v, ouverte) : null)], [taMaison(v)]));
  }

  // ── Les pages intérieures
  const interieur = (titre: string, retour: () => void, ...corps: (HTMLElement | null)[]): HTMLElement => qui.dedans({ cle: 'retour-famille', titre, dit: `${titre}. Revenir en arrière`, retour }, ...corps);
  const fermer = (): void => aller({ genre: 'tout' });
  function heritier(v: VueLignee, sur: boolean): HTMLElement {
    const t = v.heritage;
    const revenir = (): void => aller({ genre: 'heritier' });
    if (sur) return interieur(`Passer la main à ${t.choisi.genre === 'neveu' ? enPhrase(t.choisi.nom) : t.choisi.nom} ?`, revenir, note('On ne revient pas en arrière. Tu joueras désormais avec lui ou elle, avec son âge et son métier.'),
      h('div', 'cadre-r', ...([['Ce qui passe', 'Les pièces, les maisons, les terres, les réserves, les bêtes, les gens, le rang, la réputation, les couleurs et les dettes'], ['L’estime', 'Les deux tiers'], ['Le savoir-faire', t.savoirs.length ? `Le sien. Ce que tu sais en maître (${t.savoirs.join(', ')}), il ou elle l’apprendra deux fois plus vite` : 'Le sien'], ['Toi', 'Tu restes à la maison, et tu aides un peu']] as const).map(([titre, sous]) => std.ligne({ titre, sous }))),
      h('div', 'deux-boutons-std', std.bouton({ texte: 'Pas encore', cle: 'heritier/non', dit: 'Pas encore', clair: true, faire: revenir }), grand('heritier/oui', 'Passer la main', () => { if (agir(passerLaMain)) { ecran = { genre: 'tout' }; o.quitter(); } })));
    const NOTES = { enfant: '', apprenti: 'travaille chez toi ; tu l’adopterais', neveu: 'viendrait d’un autre pays' } as const;
    const autres = v.enfants.filter((e) => e.age >= 18 && e.id !== t.choisi.id);
    return interieur('Mon héritier', fermer, std.colonnes([
      std.section('Qui te suivra ?', t.liste.slice(0, 12).map((p) => {
        const choisi = p.id === t.choisi.id;
        return std.ligne({ dessin: p.personne ? image('heritier', { id: p.id, nom: p.nom, personne: p.personne }) : null, titre: p.genre === 'neveu' ? p.nom : `${p.nom}, ${ans(p.age)}`, sous: majuscule([p.dans ? `adulte dans ${ans(p.dans)}` : p.metier, NOTES[p.genre]].filter(Boolean).join(', ')),
          boutons: [choisi ? h('span', 'choisi-std', 'Choisi') : p.dans || !o.peutAgir ? null : std.bouton({ texte: 'Choisir', cle: `heritier/${p.id}`, dit: `Choisir ${p.nom}`, clair: true, faire: () => void agir((x) => choisirHeritier(x, p.id)) })] });
      })),
    ], [
      std.section('Pour les autres', autres.map((e) => {
        const [terre, dot] = ([['Une terre', 'terre', `Donner une terre à ${e.nom} ?`, `${majuscule(il(e))} quitte ta maison et s’établit ici.`, donnerUneTerre], ['Une dot', 'dot', `Donner une dot à ${e.nom} ?`, `${majuscule(il(e))} quitte ta maison et se marie ailleurs.`, doter]] as const).map(([texte, cle, question, sous, commande]) =>
          std.demanderOui({ question, sous, cout: t.dot, sansRetour: true, bouton: { texte, cle: `${cle}/${e.id}`, dit: `${texte} pour ${e.nom}, ${o.nombre(t.dot)} pièces`, clair: true, faire: () => void agir((x) => commande(x, e.id)) } }));
        return h('div', 'candidat-std', std.ligne({ dessin: image('autres', e), titre: e.nom, sous: `Reste aider, si tu ne changes rien. Une terre ici, ou un mariage ailleurs, te coûte ${o.nombre(t.dot)} pièces` }),
        o.peutAgir ? h('div', 'offre-std', terre!.bouton, dot!.bouton) : null, ...terre!.question, ...dot!.question);
      })),
      /^Rien ne presse/.test(t.phrase) ? null : note(t.phrase), note('Ton héritier garde tes terres, ton rang, ton nom, et les deux tiers de ton estime.'), t.raison ? note(t.raison) : null,
      o.peutAgir ? grand('heritier/passer', 'Passer la main', () => aller({ genre: 'heritier', sur: true }), !!t.raison) : null,
    ]));
  }
  /** Le fanion, tel qu'il flottera : l'étoffe, son dessin, sa queue fendue. */
  function fanion(c: Couleurs, classe = 'fanion-r'): Element {
    const [a, b] = [TEINTES[c.a].teinte, TEINTES[c.b].teinte];
    const dedans = { uni: '', moities: `<path d="M40 0H80V100H40z" fill="${b}"/>`, bandes: `<path d="M0 16H80V34H0zM0 56H80V74H0z" fill="${b}"/>`, croix: `<path d="M32 0H48V100H32zM0 28H80V44H0z" fill="${b}"/>` }[c.dessin];
    const e = h('span', classe);
    e.innerHTML = `<svg viewBox="-3 -3 86 106" aria-hidden="true"><clipPath id="etoffe-r"><path d="M0 0H80V100L40 80L0 100z"/></clipPath><g clip-path="url(#etoffe-r)"><path d="M0 0H80V100H0z" fill="${a}"/>${dedans}</g><path d="M0 0H80V100L40 80L0 100z" fill="none" stroke="#2a1a16" stroke-width="3"/></svg>`;
    return e;
  }
  const mesCouleurs = (v: VueLignee): Ecran => ({ genre: 'couleurs', c: v.couleurs.choix ?? { a: 'rouge', b: 'or', dessin: 'moities' } });
  function couleurs(c: Couleurs): HTMLElement {
    // Ici, on reste où l'on est : seul le fanion change.
    const mettre = (x: Partial<Couleurs>): void => { ecran = { genre: 'couleurs', c: { ...c, ...x } }; o.peindre(); };
    const pots = (cle: 'a' | 'b', titre: string): HTMLElement => h('section', '', h('h2', '', titre), h('div', 'cadre-r pots-r', ...(Object.keys(TEINTES) as Teinte[]).map((id) => {
      const pot = h('i', '');
      pot.style.background = TEINTES[id].teinte;
      const b = bouton('pot-r', () => mettre({ [cle]: id }), pot);
      b.dataset.cle = `couleur/${cle}/${id}`;
      b.setAttribute('aria-label', TEINTES[id].nom);
      presser(b, c[cle] === id);
      return b;
    })));
    return interieur('Mes couleurs', fermer, std.colonnes([
      h('div', 'cadre-r essai-std', h('div', '', fanion(c), h('p', 'doux', 'Sur ton fanion, à tes portes et sur l’habit de tes gens.')), segments('dessin', 'Le dessin', (Object.keys(DESSINS_FANION) as DessinFanion[]).map((d) => [d, DESSINS_FANION[d]] as const), c.dessin, (dessin) => mettre({ dessin }))),
    ], [pots('a', 'Première couleur'), c.dessin === 'uni' ? null : pots('b', 'Seconde couleur'), grand('couleurs/oui', 'Prendre ces couleurs', () => { if (agir((x) => choisirCouleurs(x, c))) fermer(); })]));
  }
  function lettre(v: VueLignee): HTMLElement | null {
    const l = v.lettre;
    if (!l) return null;
    const repondre = (oui: boolean) => (): void => { if (agir((x) => repondreAuParti(x, oui))) fermer(); };
    const refus = std.demanderOui({ question: `Refuser l’offre du père ${l.famille} ?`, sous: 'Elle est perdue pour cette année', sansRetour: true, bouton: { texte: 'Refuser', cle: 'parti/non', dit: `Refuser l’offre du père ${l.famille}`, clair: true, faire: repondre(false) } });
    return interieur('Une lettre pour toi', fermer, h('div', 'cadre-r lettre-famille', ...l.texte.map((t, i) => h('p', i === l.texte.length - 1 ? 'signature-r' : '', insecables(t)))),
      o.peutAgir ? qui.gestes(refus.bouton, std.bouton({ texte: 'Plus tard', cle: 'parti/plus-tard', dit: 'Répondre plus tard', clair: true, faire: fermer }), std.bouton({ texte: 'Inviter', cle: 'parti/oui', dit: `Inviter ${l.nom}`, faire: repondre(true) })) : null, refus.question.length ? h('div', 'cadre-r', ...refus.question) : null);
  }
  /** Ceux de chez toi qui savent l'enseigner, comme `maitreDe` dans la simulation : des adultes, assez bons. */
  function maitres(v: VueLignee, metier: IdMetier, eleve: string): string[] {
    const petits = new Set([...v.enfants, ...v.proches].filter((x) => x.age < 18).map((x) => x.id));
    return etat!.simulation!.personnes.filter((p) => p.id !== eleve && p.statut !== 'libre' && !petits.has(p.id) && (p.metiers[metier] ?? 0) >= SAVOIR.enseigne).map((p) => (p.id === ID_JOUEUR ? 'Toi' : p.nom));
  }
  function metier(v: VueLignee, id: string): HTMLElement | null {
    const e = [...v.enfants, ...v.proches].find((x) => x.id === id);
    if (!e) return null;
    const choisir = (m: IdMetier): void => { if (agir((x) => choisirMetierEnfant(x, id, m))) montrer(id); };
    const l = v.metiers.map((m) => ({ ...m, nom: majuscule((e.sexe === 'femme' ? METIERS[m.id].elle : METIERS[m.id].lui) ?? METIERS[m.id].nom), noms: maitres(v, m.id, id) })).sort((a, b) => Number(!!b.noms.length) - Number(!!a.noms.length));
    return interieur(`Métier ${de(e.nom)}`, fermer, h('h2', '', `Que va-t-${il(e)} apprendre ?`),
      std.cases('metier-enfant', l.map((m) => {
        const doue = !!e.doue && [METIERS[m.id].nom, METIERS[m.id].lui, METIERS[m.id].elle].includes(e.doue);
        const petit = [...(doue ? [e.sexe === 'femme' ? 'Douée' : 'Doué'] : []), ...(m.noms.length > 3 ? [`${m.noms.slice(0, 2).join(', ')} et ${m.noms.length - 2} autres`] : m.noms)].join(', ');
        return { cle: `metier/${m.id}`, gros: m.nom, ...(petit && { petit }), classe: `metier-std${m.noms.length ? ' ici-std' : ''}${e.apprend === m.id ? ' choisi-std' : ''}`, dit: `${m.nom}${petit ? ` : ${petit}` : ''}${e.apprend === m.id ? `. ${majuscule(il(e))} l’apprend déjà` : ''}`, faire: () => choisir(m.id) };
      })),
      note(`En vert, quelqu’un chez toi le sait : ${il(e)} l’apprendra mieux.`), note('On peut changer plus tard, mais tout est à reprendre.'));
  }
  return {
    lire(e) {
      etat = e;
      vue = lireLignee(e);
      if (voulu && vue) {
        if (voulu.ecran === 'heritier') ecran = { genre: 'heritier' };
        else if (voulu.ecran === 'couleurs' && !vue.couleurs.raison) ecran = mesCouleurs(vue);
        voulu = undefined;
      }
      const id = std.plis.choisi(FICHE);
      return [vue, id ? [lireChronique(e)?.maison.length, lireAncien(e, id)] : 0, lireArbre(e, aieul)];
    },
    presse(e) {
      etat = e;
      const v = lireLignee(e);
      return v ? questions(v).length : 0;
    },
    corps() {
      if (!vue || !etat) return o.vide('Ta famille commence sur la carte.');
      const dedans = ecran.genre === 'lettre' ? lettre(vue) : ecran.genre === 'metier' ? metier(vue, ecran.id) : ecran.genre === 'heritier' ? heritier(vue, !!ecran.sur) : ecran.genre === 'couleurs' ? couleurs(ecran.c) : null;
      if (!dedans) ecran = { genre: 'tout' };
      return dedans ?? tout(vue);
    },
    reculer() {
      if (ecran.genre === 'tout') return false;
      aller(ecran.genre === 'heritier' && ecran.sur ? { genre: 'heritier' } : { genre: 'tout' });
      return true;
    },
    ouvrir(sujet) {
      ecran = { genre: 'tout' };
      aieul = undefined;
      qui.oublier();
      voulu = sujet;
      if (sujet?.ecran !== 'personne') return;
      std.plis.choisir(FICHE, sujet.id);
      qui.amener(`tete/${sujet.id}`);
    },
  };
}
