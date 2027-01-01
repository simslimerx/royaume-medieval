import { ACCORD, creerReglageAccord } from '../reglageAccord';
import { h } from '../dom';
import { icone } from '../icones';
import { type VueFamille, type VueFamilles, type VueLaissee, aPayer, accepterFamille, appelerFamille, chanceDeRachat, chanceDuLoyer, changerLoyer, cleDeLeurMaison, donnerVivres, gens, lieuDe, lireFamilles, nomDonne, nomDuLieu, maisonsVides, offreProposee, offrirCadeau, pieces, racheterMaison, racheterTerre, refuserAide, refuserFamille, renvoyerFamille, reparerLeurToit } from '../lectures';
import { insecables } from '../mode';
import type { EtatJeu } from '../../contrat';
import type { Outils, Rubrique } from './outils';
import { creerQui } from './qui';
import { tonDe } from './standard';

/** La page « Voisins » : les familles qui vont mal, celle qui voudrait venir, une ligne pour chacune et sa fiche dessous, puis les maisons vides et l'annonce au babillard. Tout vient de `lireFamilles`, comme leur petite carte. */

const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
const pluriel = (n: number, mot: string): string => `${n} ${mot}${n > 1 ? 's' : ''}`;
const sansPoint = (t: string): string => t.replace(/\.$/, '');
const FICHE = 'famille-fiche';

/** Ce qui ne va pas chez eux. `renvoi` : c'est toi qui les as renvoyés, il n'y a plus rien à faire. */
interface Souci { quoi: 'toit' | 'faim' | 'autre'; titre: string; court: string; cause: string; renvoi?: true }
export function souciDe(f: VueFamille): Souci | null {
  const c = f.compte;
  if (!c) return null;
  const quoi = c.demande ? 'faim' : c.toitFuit ? 'toit' : 'autre';
  const cause = c.demande ? sansPoint(f.phrase) : c.toitFuit ? 'Leur toit fuit' : sansPoint(c.cause);
  if (c.part) {
    const [, pourquoi = ''] = c.part.phrase.split(' : ');
    const dans = `dans ${pluriel(c.part.jours, 'jour')}`;
    return { quoi, titre: `Les ${f.nom} partent ${dans}`, court: `Partent ${dans}`, cause: majuscule(sansPoint(pourquoi)), ...(/renvoyés/.test(pourquoi) && { renvoi: true as const }) };
  }
  if (quoi === 'autre' && c.humeur !== 'Malheureux') return null;
  return { quoi, titre: c.humeur === 'Malheureux' ? `Les ${f.nom} sont malheureux` : `Les ${f.nom} ont besoin d’aide`, court: cause, cause };
}

export function creerFamilles(o: Outils): Rubrique {
  const { std, nombre } = o;
  const qui = creerQui(o);
  const enPieces = (n: number): string => `${nombre(n)} pièce${n > 1 ? 's' : ''}`;
  let vue: VueFamilles | null = null;
  let etat: EtatJeu | null = null;
  /** `ou` : une même image ne peut pas être à deux endroits de la page. */
  const portrait = (ou: string, f: VueFamille): Element => { const chef = etat && gens(etat).find((g) => g.famille === f.id); return chef ? o.dessinGens(`famille/${ou}`, { id: f.id, nom: f.nom, personne: chef.personne }) : icone('moi'); };
  const chezToi = (v: VueFamilles): VueFamille[] => v.familles.filter((f) => f.etape !== 'arrive' && f.etape !== 'attend' && f.etape !== 'repart');
  /** Des maisons à toi, couvertes, avec un lit, où personne ne dort. */
  const vides = (): number => (etat ? maisonsVides(etat).filter((m) => m.lits > 0).length : 0);

  // ── Les aider
  const aider = (f: VueFamille, ou: string): HTMLElement => std.bouton({ texte: 'Aider', cle: `${ou}/aider/${f.id}`, dit: `Réparer le toit des ${f.nom}`, faire: () => void o.agir((e) => reparerLeurToit(e, f.id)) });
  const donner = (f: VueFamille, ou: string, clair = false): HTMLElement => {
    const { don } = f.compte!;
    return std.bouton({ texte: 'Donner', cle: `${ou}/donner/${f.id}`, clair, dit: don.possible ? `Donner ${pluriel(don.jours, 'jour')} de vivres aux ${f.nom} : ${don.quoi}` : `Rien à donner aux ${f.nom}`, inactif: !don.possible, faire: () => void o.agir((e) => donnerVivres(e, f.id)) });
  };
  const refuser = (f: VueFamille, ou: string): HTMLElement => std.bouton({ texte: 'Refuser', cle: `${ou}/refuser-aide/${f.id}`, dit: `Refuser d’aider les ${f.nom}`, clair: true, faire: () => void o.agir((e) => refuserAide(e, f.id)) });
  function aFaire(v: VueFamilles): HTMLElement[] {
    return chezToi(v).flatMap((f) => {
      const s = souciDe(f);
      if (!s || s.renvoi) return [];
      const gestes = !o.peutAgir || s.quoi === 'autre' ? [std.voir(`a-faire/voir/${f.id}`, `les ${f.nom}`, f.ou)] : s.quoi === 'toit' ? [aider(f, 'a-faire')] : [refuser(f, 'a-faire'), donner(f, 'a-faire')];
      return [std.ligne({ dessin: portrait('a-faire', f), titre: s.titre, sous: s.cause, mal: true, ...(s.quoi === 'faim' && !f.compte!.don.possible && { note: 'Tu n’as rien à leur donner' }), boutons: gestes })];
    });
  }

  /** Un compteur et sa jauge par famille et par chose à régler : les mêmes que sur leur petite carte. */
  const reglages = new Map<string, ReturnType<typeof creerReglageAccord>>();
  const reglage = (cle: string, r: Parameters<ReturnType<typeof creerReglageAccord>['montrer']>[0], part: number): HTMLElement => {
    let x = reglages.get(cle);
    if (!x) reglages.set(cle, (x = creerReglageAccord()));
    x.montrer(r, [{ nom: ACCORD, part }]);
    return x.element;
  };

  // ── Qui voudrait venir
  /** Ce que l'on va leur proposer, à la place de ce qu'ils demandent. */
  const propositions = new Map<string, { zoneId?: string; prix?: number }>();
  function demande(f: VueFamille): HTMLElement {
    const voir = std.voir(`famille/${f.id}`, `les ${f.nom}`, f.ou);
    const { placer } = o;
    const refus = std.demanderOui({ question: `Refuser les ${f.nom} ?`, sous: f.fondateur ? `${f.fondateur} reste à ton service` : 'Ils reprennent la route aussitôt', sansRetour: true,
      bouton: { texte: 'Refuser', cle: `refuser/${f.id}`, dit: `Refuser les ${f.nom}`, clair: true, faire: () => void o.agir((e) => refuserFamille(e, f.id)) } });
    const voulu = propositions.get(f.id) ?? {};
    const offre = f.offre && 'prix' in f.offre ? offreProposee(etat!, f.id, voulu) ?? f.offre : f.offre;
    const o2 = offre && 'prix' in offre ? offre : null;
    const regler = (p: { zoneId?: string; prix?: number }): void => { propositions.set(f.id, p); o.peindre(); };
    const prendre = offre && 'prix' in offre ? std.demanderOui({ question: 'Vendre cette terre ?', sous: `Pour ${enPieces(offre.prix)}. S’ils acceptent, elle ne sera plus à toi`, sansRetour: offre.sorte === 'vendre', bouton: { texte: 'Proposer', cle: `accepter/${f.id}`, dit: `Proposer : ${offre.phrase}`, inactif: !offre.chance, faire: () => void o.agir((e) => accepterFamille(e, f.id, voulu)) } }) : null;
    const encore = f.reste === undefined ? 'en chemin' : `encore ${pluriel(f.reste, 'jour')}`;
    return h('div', 'candidat-std', std.ligne({ dessin: portrait('demande', f), titre: `Les ${f.nom}, ${f.metier.toLowerCase()}`, sous: { court: `${majuscule(f.fortune)}, ${pluriel(f.ames, 'âme')}, ${encore}`, entier: `${majuscule(f.fortune)}, ${pluriel(f.ames, 'âme')}. ${f.phrase}` },
      boutons: [prendre ? (o.peutAgir ? prendre.bouton : null) : placer && o.peutAgir ? std.bouton({ texte: offre ? 'Peindre' : 'Placer', cle: `placer/${f.id}`, dit: offre ? 'Peindre une zone à louer ou à vendre' : `Choisir où vivront les ${f.nom}`, faire: () => placer(f.id) }) : null] }),
      offre ? h('p', 'doux', insecables('raison' in offre ? offre.raison : offre.phrase)) : null,
      o2 && o.peutAgir ? reglage(`offre/${f.id}`, { nom: o2.sorte === 'louer' ? 'Loyer par an' : 'Prix de vente', valeur: o2.prix, min: 1, max: Math.max(o2.prix, o2.max), regler: (n) => regler({ ...voulu, prix: n }) }, o2.chance) : null,
      o2 ? h('p', o2.chance ? 'doux' : 'manque-r', insecables(o2.non ?? `Conseillé : ${enPieces(o2.conseille)}. Un refus, et ils s’en vont`)) : null,
      f.fondateur ? h('p', 'doux', insecables(`${f.fondateur} travaille pour toi : tu perds un ouvrier, tu gagnes un voisin.`)) : null,
      h('div', 'offre-std', o.peutAgir ? refus.bouton : null, o2 && o2.zones.length > 1 && o.peutAgir ? std.bouton({ texte: 'Autre zone', cle: `autre-zone/${f.id}`, dit: `Proposer une autre zone aux ${f.nom} : ${o2.zones.length} peuvent leur aller`, clair: true, faire: () => regler({ zoneId: o2.zones[(o2.zones.indexOf(o2.zoneId) + 1) % o2.zones.length]! }) }) : null, voir), ...refus.question, ...(prendre?.question ?? []));
  }

  // ── Chacune, et sa fiche
  /** « 48 pièces par an », ou pourquoi ils ne paient rien en ce moment. */
  const loyer = (f: VueFamille): string => (/^(Pas de loyer|Premier loyer|Tu )/.test(f.loyerDit) ? sansPoint(f.loyerDit) : `${nombre(f.loyer)} pièces par an`);
  /** « La Boulange », « Maison 2 » ; undefined : elle n'est pas bâtie. Sur leur terre, sans nom à elle, c'est « Maison des Huet » : rien de plus à dire. */
  const maisonDe = (id: string): string | undefined => {
    const brute = etat?.simulation?.familles?.familles.find((x) => x.id === id);
    const cle = brute ? cleDeLeurMaison(brute) : null;
    return !etat || cle === null || !lieuDe(etat, cle) ? undefined : nomDonne(etat, cle) ?? (brute!.maison && brute!.terre?.facon !== 'maison' ? 'Sans nom' : nomDuLieu(etat, cle));
  };
  /** Ce que l'on offre pour chaque terre ; absent : le prix conseillé. */
  const offres = new Map<string, number>();
  /** Leur terre est vendue : la racheter, à son prix. */
  function racheter(f: VueFamille): HTMLElement[] {
    const { rachat: r } = f;
    if (!r || !etat || !o.peutAgir) return [];
    if (r.attendre) return [std.ligne({ titre: 'Racheter leur terre', sous: `Ils viennent de refuser : redemande dans ${pluriel(r.attendre, 'jour')}` })];
    const offre = offres.get(f.id) ?? r.conseille;
    const cout = aPayer(offre, r);
    const { bouton, question } = std.demanderOui({ question: `Offrir ${enPieces(offre)} aux ${f.nom} ?`, cout, sous: `S’ils acceptent, ils restent et te paient ${enPieces(r.loyer)} par an`, sansRetour: true, empeche: cout > pieces(etat),
      bouton: { texte: 'Proposer', cle: `racheter-terre/${f.id}`, dit: `Offrir ${enPieces(offre)} pour racheter leur terre`, clair: true, faire: () => void o.agir((e) => racheterTerre(e, f.id, offre)) } });
    return [std.ligne({ titre: 'Racheter leur terre', sous: `Conseillé : ${enPieces(r.conseille)}${r.du ? `. Tu paies ${nombre(cout)}, sans leur dette` : ''}`, ...(cout > pieces(etat) && { note: 'Tu n’as pas assez de pièces' }) }),
      reglage(`rachat/${f.id}`, { nom: 'Ton offre', valeur: offre, min: 1, max: Math.max(r.conseille * 2, 100), regler: (n) => { offres.set(f.id, n); o.peindre(); } }, chanceDeRachat(offre, r)),
      h('div', 'offre-std', bouton), ...question];
  }
  /** Le loyer que l'on va leur demander ; absent : celui d'aujourd'hui. */
  const loyers = new Map<string, number>();
  function changer(f: VueFamille): HTMLElement[] {
    const { bail: b } = f;
    if (!b || !o.peutAgir) return [];
    const loyer = loyers.get(f.id) ?? b.actuel;
    const hausse = loyer > b.actuel;
    const { bouton, question } = std.demanderOui({ question: `Demander ${enPieces(loyer)} par an ?`, sous: `Si les ${f.nom} refusent, ils partent à la fin de la saison, et ton estime baisse de 9`, sansRetour: hausse,
      bouton: { texte: 'Demander', cle: `changer-loyer/${f.id}`, dit: `Demander ${enPieces(loyer)} par an aux ${f.nom}`, clair: true, inactif: loyer === b.actuel, faire: () => { if (o.agir((e) => changerLoyer(e, f.id, loyer))) loyers.delete(f.id); } } });
    return [std.ligne({ titre: 'Changer leur loyer', sous: b.monte ? 'Déjà monté cette saison : baisse seulement' : `Aujourd’hui : ${enPieces(b.actuel)} par an` }),
      reglage(`loyer/${f.id}`, { nom: 'Loyer par an', valeur: loyer, min: 1, max: Math.max(b.actuel, b.monte ? b.actuel : b.max), regler: (n) => { loyers.set(f.id, n); o.peindre(); } }, chanceDuLoyer(b, loyer)),
      h('div', 'offre-std', bouton), ...question];
  }
  /** De quelle famille le loyer, ou le rachat, est ouvert sous les boutons : un seul à la fois, comme « Salaire » chez les ouvriers. */
  const SA_TERRE = 'geste-terre';
  function fiche(f: VueFamille): (HTMLElement | null)[] {
    const { compte: c, chantier: t } = f;
    const renvoi = c?.renvoyable && o.peutAgir ? std.demanderOui({ question: `Renvoyer les ${f.nom} ?`, sous: 'Ils auront douze jours pour partir. Le village ne te le pardonnera pas de sitôt, et on en parlera au loin.', sansRetour: true,
      bouton: { texte: 'Renvoyer', cle: `renvoyer-famille/${f.id}`, dit: `Renvoyer les ${f.nom}`, clair: true, faire: () => void o.agir((e) => renvoyerFamille(e, f.id)) } }) : null;
    const jauge = (nom: string, dit: string, part: number, ton: Parameters<typeof std.jauge>[1]): HTMLElement => h('div', 'bonheur-std', h('p', '', h('b', '', nom), h('span', 'doux', insecables(dit))), std.jauge(part, ton));
    const [prix, surface] = (f.terre ?? '').split(/, (?=\d+ m²)/);
    return [
      c?.part ? h('p', 'manque-r', insecables(c.part.phrase)) : null,
      t ? jauge(`Leur maison : ${t.nom.toLowerCase()}`, `finie dans ${pluriel(t.jours, 'jour')}`.replace(/ /g, '\u00a0'), t.part, 'fait') : null,
      c ? jauge(`Bonheur : ${c.humeur.toLowerCase()}`, sansPoint(c.cause), c.bonheur / 100, tonDe(c.bonheur / 100, 0.3, 0.59)) : null,
      qui.faits([
        ['Bourse', `${nombre(Math.round(f.bourse))} pièce${Math.round(f.bourse) > 1 ? 's' : ''}`],
        c ? ['Vivres', c.vivres > 60 ? 'Plus de 60 jours' : pluriel(c.vivres, 'jour'), c.vivres < 8] : null,
        c?.commun?.repas ? ['Repas pris au commun', c.commun.jours < 1 ? 'Moins d’un jour' : pluriel(Math.round(c.commun.jours), 'jour')] : null,
        c?.commun?.repas ? ['Pris dans tes réserves', `${nombre(Math.max(1, c.commun.valeur))} pièce${c.commun.valeur > 1 ? 's' : ''}`] : null,
        f.terre ? ['Terre', `${majuscule(prix!.replace(/^Terre /, ''))}${surface ? `, ${surface}` : ''}`] : null,
        f.terre && !/achet/.test(f.terre) ? ['Loyer', loyer(f)] : c?.du ? ['Te doivent', `${nombre(c.du)} pièces, sur leur terre`] : null,
        c?.argent.dette ? [c.argent.dette.a === 'toi' ? 'Prêt' : 'Dette', c.argent.dette.a === 'toi' ? `Te doivent ${nombre(c.argent.dette.du)} pièces` : `${nombre(c.argent.dette.du)} pièces au marchand`, true] : null,
        maisonDe(f.id) && maisonDe(f.id) !== 'Sans nom' ? ['Maison', maisonDe(f.id)!] : null,
        ['Famille', f.membres.map((m) => m.nom).join(', ')],
      ]),
      qui.gestes(
        c?.toitFuit && o.peutAgir ? aider(f, 'fiche') : null, c && (c.demande || c.vivres < 8) && o.peutAgir ? donner(f, 'fiche', !c.demande) : null, c?.demande && o.peutAgir ? refuser(f, 'fiche') : null,
        c && o.peutAgir ? std.bouton({ texte: 'Offrir', cle: `offrir/${f.id}`, dit: c.cadeau.refus ? `Offrir : ${c.cadeau.refus}` : `Offrir aux ${f.nom} : ${c.cadeau.quoi}`, clair: true, inactif: !!c.cadeau.refus, faire: () => void o.agir((e) => offrirCadeau(e, f.id)) }) : null,
        o.peutAgir && (f.bail || f.rachat) ? std.bouton({ texte: f.bail ? 'Loyer' : 'Racheter', cle: `sa-terre/${f.id}`, dit: f.bail ? `Changer le loyer des ${f.nom}` : `Racheter la terre des ${f.nom}`, clair: true, ouvert: std.plis.choisi(SA_TERRE) === f.id, faire() { std.plis.choisir(SA_TERRE, f.id); o.peindre(); } }) : null,
        renvoi?.bouton ?? null,
        std.voir(`famille/${f.id}`, `les ${f.nom}`, f.ou)),
      c && o.peutAgir ? h('p', 'doux mot-std', insecables(sansPoint(c.cadeau.refus?.replace(/^Il te faut/, 'Pour leur offrir quelque chose, il te faut') ?? `Un cadeau à leur goût : ${c.cadeau.quoi}`))) : null,
      std.plis.choisi(SA_TERRE) === f.id && !renvoi?.question.length ? h('div', 'sous-gestes', ...racheter(f), ...changer(f)) : null,
      renvoi?.question.length ? h('div', 'sous-gestes', ...renvoi.question) : null,
    ];
  }
  const ligne = (f: VueFamille): HTMLElement[] => {
    const s = souciDe(f);
    const vit = [f.compte?.humeur ?? (f.chantier ? 'Bâtissent leur maison' : ''), f.fortune, pluriel(f.ames, 'âme')].filter(Boolean).join(', ');
    return qui.ligne({ groupe: FICHE, id: f.id, dessin: portrait('fiche', f), nom: `Les ${f.nom}, ${f.metier.toLowerCase()}`, mal: !!s, sous: { court: s?.court ?? majuscule(vit), entier: `${majuscule(vit)}. ${f.phrase}` }, fiche: () => fiche(f) });
  };

  // ── Le reste
  const laissee = (l: VueLaissee): HTMLElement[] => {
    const { bouton, question } = std.demanderOui({ question: `Racheter la maison des ${l.de} ?`, cout: l.prix, bouton: { texte: 'Racheter', cle: `racheter/${l.id}`, dit: `Racheter la maison des ${l.de}, ${nombre(l.prix)} pièces`, clair: true, inactif: !l.possible, faire: () => void o.agir((e) => racheterMaison(e, l.id)) } });
    return [std.ligne({ dessin: icone('maison'), titre: `Maison des ${l.de}`, sous: { court: `${nombre(l.prix)} pièces, ${l.jours ? `encore ${pluriel(l.jours, 'jour')}` : 'une autre famille peut la prendre'}`, entier: `${nombre(l.prix)} pièces. ${l.phrase}` }, ...(!l.possible && { note: 'Tu n’as pas assez de pièces' }),
    boutons: [o.peutAgir ? bouton : null, std.voir(`laissee/${l.id}`, `la maison des ${l.de}`, l.ou)] }), ...question];
  };
  function annonce(v: VueFamilles): HTMLElement[] {
    if (v.appel) return [std.ligne({ titre: `On cherche : ${v.appel.toLowerCase()}`, sous: 'L’annonce est clouée. Sans réponse, tes pièces te seront rendues.' })];
    if (v.raisonAnnonce) return [std.ligne({ titre: 'Pas encore possible', sous: v.raisonAnnonce })];
    return [h('p', 'doux mot-std', 'Une annonce au babillard. Tu paies les frais de route.'),
      std.cases('annonce', v.annonces.map((a) => {
        const cle = `annonce/${a.metier}`;
        const { bouton, question } = std.demanderOui({ question: `Faire venir une famille : ${a.nom} ?`, cout: a.prix, bouton: { texte: 'Faire venir', cle, dit: a.nom, faire: () => void o.agir((e) => appelerFamille(e, a.metier)) } });
        return { cle, gros: majuscule(a.nom), petit: `${nombre(a.prix)} pièces`, classe: 'metier-std', dit: `Faire venir : ${a.nom}, ${nombre(a.prix)} pièces`, faire: () => bouton.click(), dessous: question };
      }))];
  }
  function leReste(v: VueFamilles): HTMLElement | null {
    const n = vides();
    const dans = Number(/dans (\d+) jour/.exec(v.phrase)?.[1] ?? NaN);
    const l = [
      ...(v.laissees.length + n ? [{ cle: 'maisons-vides', titre: 'Maisons vides', droite: String(v.laissees.length + n), dedans: () => [...v.laissees.flatMap(laissee), ...(n ? [std.ligne({ dessin: icone('maison'), titre: n > 1 ? `${n} maisons à toi, vides` : 'Une maison à toi, vide', sous: 'Une famille pourrait y vivre' })] : [])] }] : []),
      ...(o.peutAgir ? [{ cle: 'faire-venir', titre: 'Faire venir une famille', droite: v.appel ? 'Annonce clouée' : !v.demande && dans < 100 ? `une dans ${pluriel(dans, 'jour')}` : '', dedans: () => annonce(v) }] : []),
    ];
    return l.length ? h('section', '', h('h2', '', 'Le reste'), std.rangees(l)) : null;
  }
  return {
    lire(e) { etat = e; return [(vue = lireFamilles(e)), vides()]; },
    presse(e) {
      etat = e;
      const v = lireFamilles(e);
      return v ? aFaire(v).length : 0;
    },
    corps() {
      const v = vue;
      if (!v) return o.vide('Les familles ne viennent pas encore ici.');
      const l = chezToi(v);
      const rien = std.ligne({ dessin: icone('maison'), titre: 'Personne encore', sous: v.permises ? 'Une famille bâtit sa maison elle-même' : sansPoint(v.phrase) });
      return std.page('voisins-r', std.aFaire(aFaire(v)), std.colonnes([v.demande ? std.section('Veut venir', [demande(v.demande)]) : null, std.section(v.permises ? `Sur tes terres : ${l.length} sur ${v.permises}` : 'Sur tes terres', l.length ? l.flatMap(ligne) : [rien])], [leReste(v)]));
    },
    reculer: () => false,
    ouvrir() { /* Les plis se referment d'eux-mêmes. */ },
  };
}
