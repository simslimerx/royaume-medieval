import { nombre } from '../../economie';
import type { Peintre } from '../../catalogue/peintre';
import { ACCORD, creerReglageAccord, enPourCent } from './reglageAccord';
import { AIDE } from '../../simulation/donnees/village';
import { MA_FAMILLE_BRANCHEE } from './ajouts';
import { type BoutonCarte, type CarteGens, type CaseCarte, type LigneCarte, type PliCarte, type VueCarte, cases, creerCarteGens, encadre, gestes, jauge, phrase, plis, rangee } from './carteGens';
import { h } from './dom';
import { icone } from './icones';
import { type VueFamille, type VueLaissee, chanceDeRachat, chanceDuLoyer, gens, joursDeNourriture, lireAuVillage, peutPlaire, pieces } from './lectures';
import { iconeRoyaume } from './royaume/icones';
import { portrait } from './royaume/images';
import { creerNomsFamille } from './nomsFamille';
import { creerRangeeBijoux } from './rangeeBijoux';
import type { Session } from './session';

/**
 * La petite carte d'une famille (carnet des menus, 30 décembre) : ce qu'elle demande, tout en haut ; son bonheur ; quatre cases ; le « i » et ses rangées.
 * Une famille qui voudrait venir et une maison laissée ont la même forme. La phrase entière du jeu reste à la voix.
 */
const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
const sansPoint = (t: string): string => t.replace(/\.$/, '');
const pluriel = (n: number, mot: string): string => `${nombre(n)} ${mot}${n > 1 ? 's' : ''}`;
const enPieces = (n: number): string => pluriel(n, 'pièce');

/** Ce qu'il en est du loyer, en un chiffre et un mot. */
export function loyerCourt(v: Pick<VueFamille, 'loyer' | 'loyerDit'>): { gros: string; petit: string } {
  const premier = /^Premier loyer dans (\d+) jour/.exec(v.loyerDit);
  if (premier) return { gros: `${premier[1]} j`, petit: '1er loyer' };
  if (/^Tu leur fais grâce/.test(v.loyerDit)) return { gros: 'Grâce', petit: 'Loyer' };
  if (/^(Pas de loyer|Tu ne leur prends rien)/.test(v.loyerDit)) return { gros: 'Aucun', petit: 'Loyer' };
  return { gros: nombre(v.loyer), petit: 'Loyer/an' };
}
/** « Terre louée, 80 m² » : la surface, et à qui elle est ; sans surface, c'est une maison. */
export function terreCourte(terre: string): { gros: string; petit: string } {
  const surface = /\d+ m²/.exec(terre)?.[0];
  return { gros: surface ?? 'Maison', petit: /achetée/.test(terre) ? 'À eux' : surface ? 'Louée' : 'À toi' };
}
export const etatMaison = (etat: number): { mot: string; mal: boolean } => (etat > 0.85 ? { mot: 'En bon état', mal: false } : etat > 0.6 ? { mot: 'Elle s’abîme', mal: false } : etat > 0.35 ? { mot: 'En mauvais état', mal: true } : { mot: 'Presque en ruine', mal: true });

export function creerCarteFamille(session: Session, peintre: Peintre): Pick<CarteGens, 'element'> & { suivre(maintenant: number): void } {
  const f = session.familles;
  /** La rangée ouverte, derrière le « i ». */
  let pli: string | null = null;
  // Pas de pancarte sur leur maison, pas de « Nommer » : ni la plume, ni le bouton, ni les deux champs (`nomsFamille.ts`).
  const noms = creerNomsFamille(session, () => carte.refaire());
  const carte: CarteGens = creerCarteGens('carte-famille', peintre, { champs: noms.element, fermer: () => f.fermer(), details: () => { if (f.carte) { f.carte = { ...f.carte, details: !f.carte.details }; f.renoncer(); pli = null; bijoux.oublier(); carte.refaire(true); } } });
  const bijoux = creerRangeeBijoux(peintre, () => carte.refaire());
  /** Un geste, puis on relit aussitôt. */
  const puis = (faire: () => void) => (): void => { faire(); carte.refaire(); };
  const question = (): HTMLElement | null => { const q = f.lireQuestion(); return q && carte.question(q, () => f.renoncer(), () => f.repondre()); };

  const caseBourse = (v: VueFamille): CaseCarte => ({ image: iconeRoyaume('coffre'), gros: nombre(Math.round(v.bourse)), petit: majuscule(v.fortune), dit: `Leur bourse : ${enPieces(Math.round(v.bourse))}, ${v.fortune}` });

  /** Le prix que l'on propose à ceux qui attendent, et sa jauge. */
  const prixPropose = creerReglageAccord();

  // ───────────── Ce qu'ils demandent ─────────────

  function veulentVenir(v: VueFamille): HTMLElement {
    const reste = v.reste === undefined ? 'Ils arrivent' : `Encore ${pluriel(v.reste, 'jour')}`;
    const o = v.offre && 'raison' in v.offre ? v.offre : f.offreVue();
    const refuser = { nom: 'Refuser', cle: 'refuser', dit: `Refuser les ${v.nom}`, faire: puis(() => f.refuser()) };
    if (o && 'raison' in o) return question() ?? encadre('Ils veulent une terre', [`${sansPoint(o.raison)}. ${reste}`], `${v.phrase} ${o.raison}`, [refuser, { nom: 'Peindre', cle: 'choisir-ou', dit: 'Peindre une zone à louer ou à vendre', faire: () => f.choisirOu() }]);
    if (o) {
      const louer = o.sorte === 'louer';
      prixPropose.montrer({ nom: louer ? 'Loyer par an' : 'Prix de vente', valeur: o.prix, min: 1, max: Math.max(o.prix, o.max), regler: (n) => { f.reglerPrix(n); carte.refaire(); } }, [{ nom: ACCORD, part: o.chance }]);
      const sous = `${o.surface} m²${louer ? `, loyer par an${/^Pas de loyer/.test(v.loyerDit) ? ' dès paysan libre' : ''}` : ''}. Conseillé : ${enPieces(o.conseille)}. ${reste}`;
      const non = o.non && !/trop haut/.test(o.non) ? o.non : 'S’ils refusent, ils s’en vont';
      return question() ?? encadre(louer ? 'Ils veulent louer ta terre' : 'Ils veulent acheter ta terre', [`${sous}. `, o.chance ? `${non}.` : h('b', 'mal', sansPoint(o.non ?? non))], `${o.phrase} ${v.loyerDit} ${ACCORD} : ${enPourCent(o.chance)} %. ${non}.`, [refuser, { nom: 'Proposer', cle: 'accepter', dit: `Proposer : ${o.phrase}`, inactif: !o.chance, faire: puis(() => f.accepter()) }], prixPropose.element);
    }
    return question() ?? encadre('Ils veulent s’installer', [reste], `${v.phrase} ${v.loyerDit}`, [
      { nom: 'Refuser', cle: 'refuser', dit: `Refuser les ${v.nom}`, faire: puis(() => f.refuser()) }, { nom: 'Choisir où', cle: 'choisir-ou', dit: `Choisir où vivront les ${v.nom}`, faire: () => f.choisirOu() },
    ]);
  }
  function demande(v: VueFamille, { bras, emprunt }: Demandes): HTMLElement | null {
    const c = v.compte!;
    if (emprunt) {
      const assez = pieces(session.partie.etat) >= emprunt;
      return encadre(`Ils veulent ${enPieces(emprunt)}`, assez ? ['Ils n’ont presque plus rien'] : [h('b', 'mal', `${nombre(Math.floor(pieces(session.partie.etat)))} / ${nombre(emprunt)}`), ' pièces'],
        `Ils n’ont presque plus rien. « Nous prêterais-tu ${enPieces(emprunt)} ? »${assez ? '' : ' Tu n’as pas assez de pièces.'}`, [
          { nom: 'Refuser', cle: 'emprunt/non', dit: `Refuser de prêter aux ${v.nom}`, faire: puis(() => f.repondreEmprunt(false)) }, { nom: 'Prêter', cle: 'emprunt/oui', dit: `Prêter ${enPieces(emprunt)} aux ${v.nom}`, inactif: !assez, faire: puis(() => f.repondreEmprunt(true)) },
        ]);
    }
    if (bras) return encadre(`Ils veulent ${bras.personne} ${pluriel(bras.jours, 'jour')}`, [`Contre ${enPieces(bras.prix)}`], `Ils ont trop d’ouvrage : ils voudraient ${bras.personne} pendant ${pluriel(bras.jours, 'jour')}, et te donneraient ${enPieces(bras.prix)}.`, [
      { nom: 'Refuser', cle: 'bras/non', dit: `Refuser : ${bras.personne} reste chez toi`, faire: puis(() => f.repondreBras(false)) }, { nom: 'Accepter', cle: 'bras/oui', dit: `Accepter : ${bras.personne} va chez eux ${pluriel(bras.jours, 'jour')}, contre ${enPieces(bras.prix)}`, faire: puis(() => f.repondreBras(true)) },
    ]);
    if (!c.demande) return null;
    const { don } = c;
    const tiens = Math.floor(joursDeNourriture(session.partie.etat));
    const sous = !don.possible ? 'Tu n’as rien à leur donner' : don.jours < AIDE.jours ? `Tu peux en donner ${don.jours}` : `Tu en as pour ${pluriel(tiens, 'jour')}`;
    return encadre(`Il leur manque ${pluriel(AIDE.jours, 'jour')} de pain`, [don.possible ? sous : h('b', 'mal', sous)], `Il leur manque ${pluriel(AIDE.jours, 'jour')} de pain. ${sous}.`, [
      { nom: 'Refuser', cle: 'aide/non', dit: `Refuser d’aider les ${v.nom}`, faire: puis(() => f.refuserAide()) }, { nom: 'Donner', cle: 'aide/oui', dit: don.possible ? `Donner ${pluriel(don.jours, 'jour')} de vivres : ${don.quoi}` : sous, inactif: !don.possible, faire: puis(() => f.donnerVivres()) },
    ]);
  }
  /** Leur départ est annoncé : ce n'est pas une demande, mais rien ne presse davantage. */
  function depart(v: VueFamille): HTMLElement | null {
    const p = v.compte?.part;
    return p ? encadre(`Ils partent dans ${pluriel(p.jours, 'jour')}`, [majuscule(sansPoint(p.phrase.split(' : ')[1] ?? ''))], p.phrase) : null;
  }

  // ───────────── La carte ─────────────

  function visiteurs(v: VueFamille): (HTMLElement | null)[] {
    const elle = /\bElle voudrait/.test(v.phrase);
    const o = f.offreVue();
    return [
      veulentVenir(v),
      rangee(icone('moi'), v.caractere, v.enfants ? pluriel(v.enfants, 'enfant') : 'Sans enfant', { dit: `Caractère : ${v.caractere}. ${v.caracterePhrase} ${v.enfants ? pluriel(v.enfants, 'enfant') : 'Sans enfant'}.` }),
      v.fondateur ? rangee(iconeRoyaume('gens'), `${elle ? 'Elle' : 'Il'} partira de chez toi`, '', { dit: v.phrase }) : null,
      o ? cases([caseBourse(v), { image: icone('terrain'), gros: `${o.surface} m²`, petit: o.maison ? 'Ta maison' : 'Ils bâtiront', dit: o.phrase },
        o.sorte === 'louer' ? { image: icone('commerce'), gros: nombre(o.prix), petit: 'Loyer/an', ton: 'bon', dit: `${enPieces(o.prix)} par an. ${v.loyerDit}` } : { image: icone('commerce'), gros: nombre(o.comptant), petit: 'Tout de suite', ton: 'bon', dit: `${enPieces(o.comptant)} tout de suite${o.comptant < o.prix ? `, et ${enPieces(o.prix - o.comptant)} sur leur récolte, en deux ans` : ''}` }])
      : cases([caseBourse(v), { image: icone('terrain'), gros: `${v.surface} m²`, petit: 'Voulus', dit: `Ils veulent une terre de ${v.surface} m²` }, { image: icone('commerce'), gros: nombre(v.loyer), petit: session.partie.etat.simulation?.terres ? 'Paieraient' : 'Loyer/an', ton: 'bon', dit: `Ils paieraient environ ${enPieces(v.loyer)} par an. ${v.loyerDit}` }]),
      o ? gestes([{ nom: 'Voir la terre', cle: 'voir-terre', image: icone('regarder'), dit: 'Voir sur la carte la terre qu’ils demandent', faire: () => f.voirLaZone() },
        ...(o.zones.length > 1 ? [{ nom: 'Autre zone', cle: 'autre-zone', image: icone('terrain'), dit: `Leur proposer une autre zone : ${o.zones.length} peuvent leur aller`, faire: puis(() => f.autreZone()) }] : [])]) : null,
    ];
  }
  function chezEux(v: VueFamille, d: Demandes): (HTMLElement | null)[] {
    const { compte: c, chantier: t } = v;
    const l: CaseCarte[] = [caseBourse(v)];
    if (c) l.push({ image: icone('repas'), gros: c.vivres > 60 ? '60 j +' : `${c.vivres} j`, petit: 'Vivres', ton: c.vivres < 8 ? 'mal' : '', dit: `Leurs vivres : ${c.vivres > 60 ? 'plus de 60 jours' : pluriel(c.vivres, 'jour')}` });
    if (v.terre) l.push({ image: icone('terrain'), ...terreCourte(v.terre), dit: v.terre });
    const dette = c?.argent.dette;
    if (dette) l.push({ image: icone('commerce'), gros: nombre(dette.du), petit: 'Dette', ton: 'mal', dit: `Leur dette : ils ${dette.a === 'toi' ? 'te doivent' : 'doivent au marchand'} ${enPieces(dette.du)}` });
    else if (c?.du) l.push({ image: icone('commerce'), gros: nombre(c.du), petit: 'Te doivent', dit: `Ils te doivent encore ${enPieces(c.du)} pour leur terre` });
    else if (v.terre) l.push({ image: icone('commerce'), ...loyerCourt(v), dit: `Leur loyer. ${/^(Pas|Premier|Tu )/.test(v.loyerDit) ? v.loyerDit : `${enPieces(v.loyer)} par an. ${v.loyerDit}`}` });
    const humeur = c && (c.humeur === 'Contents' ? 'bon' : c.humeur === 'Malheureux' ? 'mal' : '');
    const veut = c ? demande(v, d) : null;
    const maison = v.maisonId;
    const toit = maison && !t && v.etape !== 'emmenage';
    const ouvert = !!maison && session.toits.has(maison);
    // Avant d'avoir un compte, et hors du chantier de leur maison : où ils en sont.
    const [ou = '', suite = ''] = sansPoint(v.phrase).split('. ');
    return [
      veut, depart(v),
      t ? rangee(icone('maison'), t.nom, `${t.numero} sur 10, ${pluriel(t.jours, 'jour')}`, { jauge: jauge(t.part), dit: `Leur maison : ${t.nom}, étape ${t.numero} sur 10. ${v.phrase}` }) : null,
      c ? rangee(iconeRoyaume('coeur'), c.humeur, c.toitFuit ? 'Leur toit fuit' : sansPoint(c.cause), {
        ton: humeur || '', jauge: jauge(c.bonheur / 100, humeur === 'mal' ? 'mal' : humeur ? '' : 'gene'), dit: `Bonheur : ${c.humeur}, ${Math.round(c.bonheur)} sur 100. ${c.toitFuit ? 'Leur toit fuit' : c.cause}`,
        geste: c.toitFuit ? { nom: 'Aider', cle: 'aider', dit: `Aider les ${v.nom} : réparer leur toit`, faire: puis(() => f.reparerToit()) } : undefined,
      }) : t ? null : rangee(icone('maison'), ou, suite, { dit: v.phrase }),
      cases(l),
      veut || v.etape === 'repart' ? null : gestes([
        ...(c ? [{ nom: 'Donner', cle: 'donner', image: icone('cadeau'), dit: c.don.possible ? `Donner ${pluriel(c.don.jours, 'jour')} de vivres : ${c.don.quoi}` : 'Donner : tu n’as rien à leur donner', inactif: !c.don.possible, faire: puis(() => f.donnerVivres()) }] : []),
        { nom: 'Suivre', cle: 'suivre', image: icone('regarder'), dit: `Suivre les ${v.nom} sur la carte`, faire: () => f.suivre() },
        ...(toit ? [{ nom: 'Toit', cle: 'toit', image: icone('toit'), dit: ouvert ? 'Fermer leur toit' : 'Ouvrir leur toit', faire: puis(() => session.basculerToitDe(maison)) }] : []),
        ...(f.nommable(v.id) ? [{ nom: 'Nommer', cle: 'nommer', image: icone('plume'), dit: `Changer le nom des ${v.nom}, ou celui de leur maison`, faire: puis(() => f.basculerNoms()) }] : []),
      ]),
      noms.ligne(v.id),
    ];
  }

  /** Racheter leur terre : le prix conseillé, ce que l'on offre, et ce qui sort vraiment de la bourse. */
  const compteur = creerReglageAccord();
  function rachat(v: VueFamille, r: NonNullable<VueFamille['rachat']>): HTMLElement {
    const [offre, cout, tiens] = [f.offre!, f.coutDuRachat()!, Math.floor(pieces(session.partie.etat))];
    const manque = cout > tiens;
    compteur.montrer({ nom: 'Ton offre', valeur: offre, min: 1, max: Math.max(r.conseille * 2, 100), regler: (n) => { f.reglerOffre(n); carte.refaire(); } }, [{ nom: ACCORD, part: chanceDeRachat(offre, r) }]);
    return encadre('Racheter leur terre', [`Prix conseillé : ${enPieces(r.conseille)}. `, ...(r.du ? [`Ils te doivent ${nombre(r.du)} : tu paies ${nombre(cout)}. `] : []), ...(manque ? [h('b', 'mal', `Tu n’as que ${enPieces(tiens)}`)] : [`S’ils acceptent, ils restent et te paient ${enPieces(r.loyer)} par an`])],
      `Racheter la terre des ${v.nom}. Prix conseillé : ${enPieces(r.conseille)}. ${ACCORD} : ${enPourCent(chanceDeRachat(offre, r))} %.`, [
        { nom: 'Plus tard', cle: 'rachat/non', dit: 'Plus tard', faire: puis(() => f.basculerOffre()) }, { nom: 'Offrir', cle: 'rachat/oui', dit: `Offrir ${enPieces(offre)}`, inactif: manque, faire: puis(() => f.offrirPourLaTerre()) },
      ], compteur.element);
  }

  /** Changer leur loyer : baisser leur va toujours ; monter, la jauge le dit. */
  const reglageLoyer = creerReglageAccord();
  function bail(v: VueFamille, b: NonNullable<VueFamille['bail']>): HTMLElement {
    const loyer = f.loyer!;
    const chance = chanceDuLoyer(b, loyer);
    const bloque = b.monte && loyer > b.actuel;
    reglageLoyer.montrer({ nom: 'Loyer par an', valeur: loyer, min: 1, max: Math.max(b.actuel, b.monte ? b.actuel : b.max), regler: (n) => { f.reglerLoyer(n); carte.refaire(); } }, [{ nom: ACCORD, part: chance }]);
    const sous = b.monte ? 'Il a déjà monté cette saison : il ne peut que baisser' : loyer > b.actuel ? 'S’ils refusent, ils partent à la fin de la saison' : loyer < b.actuel ? 'Plus bas, ils acceptent toujours' : 'Une seule hausse par saison';
    return encadre('Changer leur loyer', [`Aujourd’hui : ${enPieces(b.actuel)} par an${b.plusTard ? ', dès paysan libre' : ''}. ${sous}`], `Changer le loyer des ${v.nom}. ${sous}. ${ACCORD} : ${enPourCent(chance)} %.`, [
      { nom: 'Plus tard', cle: 'loyer/non', dit: 'Plus tard', faire: puis(() => f.basculerLoyer()) }, { nom: 'Demander', cle: 'loyer/oui', dit: `Demander ${enPieces(loyer)} par an`, inactif: loyer === b.actuel || bloque, faire: puis(() => f.demanderLoyer()) },
    ], reglageLoyer.element);
  }

  // ───────────── Derrière le « i » ─────────────

  const lignesArgent = (v: VueFamille): LigneCarte[] => {
    const c = v.compte!;
    const { dette, maison } = c.argent;
    const loyer = loyerCourt(v);
    return [
      ['Gagné en un an', nombre(c.argent.gagne)], ['Dépensé en un an', nombre(c.argent.depense)],
      ...(c.dernier ? [['Dernier loyer', c.dernier] as const] : loyer.petit === '1er loyer' ? [['Premier loyer', `dans ${loyer.gros.replace(' j', ' jours')}`] as const] : [['Dernier loyer', 'Aucun'] as const]),
      ...(dette ? [[dette.a === 'toi' ? 'Te doivent' : 'Doivent au marchand', enPieces(dette.du), 'mal'] as const] : []), ...(c.du ? [['Te doivent pour leur terre', enPieces(c.du)] as const] : []),
      ...(maison ? [[`Leur maison, niveau ${maison.degre}`, enPieces(maison.valeur)] as const] : []),
    ];
  };
  function details(v: VueFamille): (HTMLElement | null)[] {
    const c = v.compte;
    const l: PliCarte[] = [
      { cle: 'famille', titre: 'Famille', droite: String(v.ames), lignes: v.membres.map((m) => [`${m.nom}, ${pluriel(m.age, 'an')}`, majuscule(m.fait || m.quoi)] as const) },
      ...(c ? [
        { cle: 'bonheur', titre: 'Leur bonheur', droite: String(Math.round(c.bonheur)), lignes: [...c.causes].sort((a, b) => b.points - a.points).map((x) => [x.quoi, `${x.points > 0 ? '+' : '−'}${Math.abs(x.points)}`, x.points > 0 ? 'bon' : 'mal'] as const) },
        { cle: 'argent', titre: 'Leur argent', droite: nombre(Math.round(v.bourse)), lignes: lignesArgent(v) },
      ] : []),
      { cle: 'gouts', titre: 'Leurs goûts', lignes: [['Caractère', v.caractere], ['Ils aiment', majuscule(v.gouts)]] },
    ];
    const rangees = plis(l, pli, (cle) => { pli = cle; carte.refaire(); });
    if (!c) return [rangees];
    const q = question();
    // Le rachat prend toute la carte : sur un téléphone couché, il serait caché sous les rangées.
    if (q) return f.offre !== null || f.loyer !== null ? [q] : [rangees, q];
    const grand = MA_FAMILLE_BRANCHEE ? v.membres.find((x) => peutPlaire(session.partie.etat, x.id)) : undefined;
    const aOffrir = f.bijoux();
    const b = bijoux.choisi(aOffrir);
    const boutons: BoutonCarte[] = [
      ...(grand ? [{ nom: grand.nom, cle: 'rencontrer', image: icone('moi'), dit: `Faire connaissance avec ${grand.nom}`, faire: () => session.maFamille.ouvrir(grand.id) }] : []),
      { nom: 'Offrir', cle: 'offrir', image: iconeRoyaume('coeur'), dit: b ? `Offrir : ${b.nom}` : c.cadeau.refus ? `Offrir : ${c.cadeau.refus}` : `Offrir : ${c.cadeau.quoi}`, inactif: !b && !!c.cadeau.refus, faire: puis(() => { if (b) f.offrirBijou(b); else f.offrir(); }) },
      ...(v.rachat ? [{ nom: 'Racheter', cle: 'racheter-terre', image: icone('commerce'), dit: v.rachat.attendre ? `Racheter leur terre : ils viennent de refuser, redemande dans ${pluriel(v.rachat.attendre, 'jour')}` : `Racheter la terre des ${v.nom}`, inactif: !!v.rachat.attendre, faire: puis(() => f.basculerOffre()) }] : []),
      ...(v.bail ? [{ nom: 'Loyer', cle: 'changer-loyer', image: icone('commerce'), dit: `Changer le loyer des ${v.nom}`, faire: puis(() => f.basculerLoyer()) }] : []),
      ...(c.renvoyable ? [{ nom: 'Renvoyer', cle: 'renvoyer', image: icone('renvoyer'), dit: `Renvoyer les ${v.nom}`, ton: 'mal' as const, faire: puis(() => f.renvoyer()) }] : []),
    ];
    if (v.rachat && f.offre !== null) return [rachat(v, v.rachat)];
    if (v.bail && f.loyer !== null) return [bail(v, v.bail)];
    return [rangees, gestes(boutons), b ? phrase(`Offrir : ${b.nom}.`) : phrase(c.cadeau.refus ?? `Offrir : ${c.cadeau.quoi}, à leur goût.`, c.cadeau.refus ? 'mal' : ''), ...bijoux.dessiner(aOffrir, (x) => `Leur bonheur : +${x.bonheur}.`)];
  }

  // ───────────── Une maison laissée ─────────────

  function laissee(l: VueLaissee): VueCarte {
    const { mot, mal } = etatMaison(l.etat);
    const jours = l.jours ? `encore ${pluriel(l.jours, 'jour')}` : 'une autre famille peut la prendre';
    const tiens = Math.floor(pieces(session.partie.etat));
    return {
      cle: JSON.stringify([l.id, l.de, l.prix, l.jours, mot, Math.round(l.etat * 100), l.possible, !l.possible && tiens, f.lireQuestion()]), nom: `Maison des ${l.de}`, sous: 'Ils sont partis', dit: l.phrase, portrait: { cle: 'maison', dessiner: () => icone('maison') },
      corps: () => [
        question() ?? encadre('La racheter ?', l.possible ? [`${enPieces(l.prix)}, ${jours}`] : [h('b', 'mal', `${nombre(tiens)} / ${nombre(l.prix)}`), ` pièces, ${jours}`], `La racheter ? ${enPieces(l.prix)}. ${l.phrase}${l.possible ? '' : ' Tu n’as pas assez de pièces.'}`, [
          { nom: 'Plus tard', cle: 'plus-tard', dit: 'Plus tard : fermer', faire: () => f.fermer() }, { nom: 'Racheter', cle: 'racheter', dit: `Racheter la maison des ${l.de}, ${enPieces(l.prix)}`, inactif: !l.possible, faire: puis(() => f.racheter()) },
        ]),
        rangee(icone('maison'), mot, '', { ton: mal ? 'mal' : '', jauge: jauge(l.etat, mal ? 'mal' : ''), dit: `Son état : ${mot.toLowerCase()}` }),
      ],
    };
  }

  interface Demandes { bras: { personne: string; jours: number; prix: number } | null; emprunt: number }
  function lire(): VueCarte | null {
    const l = f.lireLaissee();
    if (l) { noms.suivre('', ''); return laissee(l); }
    const v = f.lire();
    if (!v || !f.carte) return null;
    noms.suivre(v.id, v.nom);
    const nommable = f.nommable(v.id);
    const { etat } = session.partie;
    const { details: ouvert } = f.carte;
    const venir = v.etape === 'arrive' || v.etape === 'attend';
    const c = v.compte;
    const marche = c && !c.demande ? lireAuVillage(etat) : undefined;
    const d: Demandes = { bras: marche?.bras?.etape === 'demande' && marche.bras.famille === v.id ? marche.bras : null, emprunt: marche?.emprunt?.famille === v.id ? marche.emprunt.somme : 0 };
    const chef = gens(etat).find((g) => g.famille === v.id) ?? gens(etat).find((g) => v.fondateur && g.nom === v.fondateur);
    return {
      cle: JSON.stringify([v.id, v.nom, v.etape, v.phrase, v.ames, v.reste, Math.round(v.bourse), v.chantier, v.terre, v.loyer, v.loyerDit, v.offre, f.offreVue(), v.rachat, v.bail, f.loyer, f.offre, f.offre !== null && Math.floor(pieces(etat)), f.lireQuestion(), d, d.emprunt && Math.floor(pieces(etat)), c?.demande && Math.floor(joursDeNourriture(etat)), c && [Math.round(c.bonheur), c.cause, c.vivres, c.toitFuit, c.demande, c.du, c.don, c.cadeau, c.renvoyable, c.part, c.argent.dette], ouvert, ouvert && c && f.bijoux().map((x) => [x.ressource, x.libres]), ouvert && [pli, v.membres, c?.causes, c?.argent, c?.dernier], session.toits.has(v.maisonId ?? ''), nommable, f.noms, noms.ligne(v.id)?.textContent]),
      nommer: nommable ? { dit: `Les ${v.nom}. Changer leur nom, ou celui de leur maison`, ouvert: f.noms, faire: puis(() => f.basculerNoms()) } : undefined,
      nom: `Les ${v.nom}`, sous: `${majuscule(v.metier)}, ${pluriel(v.ames, 'âme')}`, dit: `${v.phrase} ${v.loyerDit}`, details: ouvert,
      portrait: { cle: `${v.id}/${chef?.id ?? ''}`, dessiner: () => (chef ? portrait(peintre, `famille/${v.id}`, v.nom, chef.personne) : icone('moi')) },
      corps: () => (ouvert ? details(v) : venir ? visiteurs(v) : chezEux(v, d)),
    };
  }
  let montree = '';
  return {
    element: carte.element,
    suivre(maintenant) {
      const id = f.carte?.id ?? '';
      if (id !== montree) { montree = id; pli = null; bijoux.oublier(); carte.refaire(true); }
      carte.suivre(maintenant, !!f.carte && session.visite && !session.tiroir && !f.trace, lire);
    },
  };
}
