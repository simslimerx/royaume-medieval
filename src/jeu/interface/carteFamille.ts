import type { Peintre } from '../../catalogue/peintre';
import { bouton, h } from './dom';
import { type NomIcone, icone } from './icones';
import { type VueFamille, type VueLaissee, gens, lireAuVillage, peutPlaire } from './lectures';
import { MA_FAMILLE_BRANCHEE } from './ajouts';
import { insecables } from './mode';
import { dessinerQuestion } from './questionCarte';
import { creerNomsFamille } from './nomsFamille';
import { iconeRoyaume } from './royaume/icones';
import { portrait } from './royaume/images';
import type { Session } from './session';

/**
 * La petite carte d'une famille (maquettes b16) : une demande, avec Refuser et Choisir où ; ou une famille installée. Le « i » montre ses membres, son
 * caractère, ce qui les rend heureux ou non, et leur année. Une maison laissée y dit son prix.
 */
const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
const s = (n: number): string => (n > 1 ? 's' : '');

export function creerCarteFamille(session: Session, peintre: Peintre): { element: HTMLElement; suivre(maintenant: number): void } {
  const f = session.familles;
  const titre = h('b', '');
  // Pas de pancarte sur leur maison, pas de « Nommer » : ni la plume, ni les deux champs (`nomsFamille.ts`).
  const noms = creerNomsFamille(session, () => { prochain = 0; vu = ''; });
  const nommer = (): void => { f.basculerNoms(); prochain = 0; vu = ''; };
  const plume = bouton('titre-lieu', nommer, h('span', ''), icone('plume'));
  plume.setAttribute('aria-label', 'Changer leur nom');
  const infos = bouton('infos-famille', () => { if (f.carte) { f.carte = { ...f.carte, details: !f.carte.details }; prochain = 0; corps.scrollTop = 0; } }, iconeRoyaume('savoir'));
  infos.setAttribute('aria-label', 'En savoir plus');
  const fermer = bouton('fermer', () => f.fermer(), icone('croix'));
  fermer.setAttribute('aria-label', 'Fermer');
  const corps = h('div', 'corps-famille');
  const question = h('div', 'question-carte');
  const pied = h('div', 'pied-famille');
  const element = h('div', 'carte-famille', h('div', 'tete-crans', h('p', '', titre, plume), infos, fermer), noms.element, corps, question, pied);
  element.hidden = true;
  element.setAttribute('role', 'dialog');
  let vu = '';
  let prochain = 0;
  let appui = false;
  element.addEventListener('pointerdown', () => { appui = true; });
  for (const fin of ['pointerup', 'pointercancel', 'pointerleave'] as const) element.addEventListener(fin, () => { appui = false; });

  const poserQuestion = (): void => { question.replaceChildren(...dessinerQuestion(f.lireQuestion(), () => { f.repondre(); prochain = 0; })); };
  const ligne = (ic: NomIcone | Element, nom: string, valeur = '', classe = ''): HTMLElement => h('div', 'ligne-famille', typeof ic === 'string' ? icone(ic) : ic, h('span', '', insecables(nom)), h('b', classe, insecables(valeur)));
  const demande = (v: VueFamille): HTMLElement[] => [
    ligne('marteau', `${majuscule(v.metier)}, ${v.fortune}`, `${v.ames} âme${s(v.ames)}${v.enfants ? `, ${v.enfants} enfant${s(v.enfants)}` : ''}`), ligne('moi', 'Caractère', v.caractere), ligne(iconeRoyaume('coffre'), 'Leur bourse', `${v.bourse} pièces`),
    ...(v.fondateur ? [ligne(iconeRoyaume('gens'), 'Travaille pour toi', 'il partira de chez toi')] : []),
    ligne('agrandir', 'Veut une terre', `${v.surface} m²`), ligne('commerce', 'Paiera par an', `environ ${v.loyer} pièces`, 'bon'),
  ];
  const chezEux = (v: VueFamille): HTMLElement[] => {
    const chef = gens(session.partie.etat).find((g) => g.famille === v.id);
    const plein = h('i', '');
    plein.style.width = `${Math.round((v.chantier?.part ?? 0) * 100)}%`;
    const c = v.compte;
    const joie = h('i', c && c.bonheur < 30 ? 'mal' : c && c.bonheur < 60 ? 'gene' : '');
    joie.style.width = `${Math.round(c?.bonheur ?? 0)}%`;
    return [
      ligne(chef ? portrait(peintre, `famille/${v.id}`, v.nom, chef.personne) : 'moi', `${majuscule(v.metier)}, ${v.fortune}`, `${v.ames} âme${s(v.ames)}`),
      ...(v.chantier ? [h('div', 'ligne-famille', icone('maison'), h('span', '', `${v.chantier.nom}`, h('span', 'jauge-recolte', plein)), h('b', '', `${v.chantier.numero} sur 10`))] : []),
      ...(c ? [
        h('div', 'ligne-famille', iconeRoyaume('coeur'), h('span', '', 'Bonheur', h('span', 'jauge-recolte', joie)), h('b', c.bonheur >= 60 ? 'bon' : c.bonheur < 30 ? 'mal' : '', c.humeur)),
        c.toitFuit ? h('div', 'ligne-famille', icone('toit'), h('span', '', 'Leur toit fuit'), bouton('aider', () => f.reparerToit(), 'Aider')) : ligne(iconeRoyaume(c.bonheur >= 60 ? 'valide' : 'savoir'), c.cause),
        ligne(iconeRoyaume('coffre'), 'Leur bourse', `${Math.round(v.bourse)} pièce${s(v.bourse)}`),
        ...(c.argent.dette ? [ligne('commerce', c.argent.dette.a === 'toi' ? 'Te doivent' : 'Doivent au marchand', `${c.argent.dette.du} pièce${s(c.argent.dette.du)}`, 'mal')] : []),
        ligne(iconeRoyaume('repas'), 'Leurs vivres', c.vivres > 60 ? 'plus de 60 jours' : `${c.vivres} jour${s(c.vivres)}`, c.vivres < 8 ? 'mal' : ''),
      ] : []),
      ...(v.terre ? [ligne('terrain', v.terre)] : []),
      ...(v.terre && !/achet/.test(v.terre) ? [ligne('commerce', 'Loyer par an', `${v.loyer} pièces`)] : c?.du ? [ligne('commerce', 'Te doivent encore', `${c.du} pièces`)] : []),
    ];
  };
  const vide = (l: VueLaissee): HTMLElement[] => [
    ligne('commerce', 'Pour la racheter', `${l.prix} pièces`), ligne('maison', 'Son état', l.etat > 0.85 ? 'bon' : l.etat > 0.6 ? 'elle s’abîme' : l.etat > 0.35 ? 'mauvais' : 'presque en ruine', l.etat > 0.6 ? '' : 'mal'), ligne('heure', 'Pour te décider', l.jours ? `${l.jours} jour${s(l.jours)}` : 'c’est le moment'),
  ];
  /** Leur année en pièces, au prix des choses. */
  const annee = (v: VueFamille): HTMLElement[] => {
    const c = v.compte;
    if (!c) return [];
    const a = c.avant ?? c.an;
    const p = (n: number): string => `${Math.round(n)}`;
    return [
      ...[...c.causes].sort((x, y) => y.points - x.points).map((x) => ligne(iconeRoyaume(x.points > 0 ? 'valide' : 'baisse'), x.quoi, `${x.points > 0 ? '+' : '−'}${Math.abs(x.points)}`, x.points > 0 ? 'bon' : 'mal')),
      ligne('commerce', 'Gagné, dépensé en un an', `${p(c.argent.gagne)}, ${p(c.argent.depense)}`), h('p', 'mot-famille', insecables(c.argent.metier)),
      ...(c.argent.maison ? [ligne('maison', `Leur maison, niveau ${c.argent.maison.degre}`, `${c.argent.maison.valeur} pièces`), h('p', 'mot-famille', insecables(`${c.argent.achats.length ? `${c.argent.achats.slice(0, 3).map((x) => `${x.quoi}${x.jours < 1 ? ' aujourd’hui' : ` il y a ${x.jours} jour${s(x.jours)}`}`).join(', ')}. ` : ''}Ils l’améliorent une fois par an : la prochaine fois dans ${c.argent.prochaine} jour${s(c.argent.prochaine!)}.`.replace(/^./, (t) => t.toUpperCase())))] : []),
      h('p', 'mot-famille', insecables(`${c.avant ? 'L’an dernier' : 'Depuis leur arrivée'}, compté en pièces : produit ${p(a.produit)}, mangé ${p(a.mange)}, bois, sel et habits ${p(a.besoins)}, donné chez toi ${p(a.impots + a.rendu)}${a.maison ? `, mis dans la maison ${p(a.maison)}` : ''}${a.recu ? `, reçu de toi ${p(a.recu)}` : ''}. Mis de côté pour la maison : ${c.cote}.`)),
    ];
  };
  const details = (v: VueFamille): HTMLElement[] => [
    ...v.membres.map((m) => ligne('moi', `${m.nom}, ${m.age} ans`, m.fait || m.quoi)), h('p', 'mot-famille', insecables(`${v.caractere} : ${v.caracterePhrase.charAt(0).toLowerCase()}${v.caracterePhrase.slice(1)} Ils aiment ${v.gouts}.`)), ...annee(v),
    ...(v.compte ? [h('p', 'mot-famille', insecables(v.compte.cadeau.refus ?? `Un cadeau à leur goût : ${v.compte.cadeau.quoi}. Il compte double.`))] : []),
  ];
  const action = (ic: NomIcone | Element, dire: string, faire: () => void): HTMLElement => bouton('action-meuble', faire, typeof ic === 'string' ? icone(ic) : ic, h('span', '', dire));
  return {
    element,
    suivre(maintenant) {
      const la = !!f.carte && session.visite && !session.tiroir && !f.trace;
      if (element.hidden === la) { element.hidden = !la; vu = ''; prochain = 0; corps.scrollTop = 0; }
      if (!la || maintenant < prochain || appui) return;
      prochain = maintenant + 500;
      const l = f.lireLaissee();
      infos.hidden = !!l;
      if (l) { [titre.hidden, plume.hidden] = [false, true]; noms.suivre('', ''); }
      if (l) {
        const dit = JSON.stringify([l.prix, l.jours, l.phrase, l.possible, f.lireQuestion()]);
        if (dit === vu) return;
        vu = dit;
        titre.textContent = `Maison des ${l.de}`;
        element.setAttribute('aria-label', titre.textContent);
        peintre.oublier(corps);
        corps.replaceChildren(...vide(l), h('p', 'mot-famille', insecables(`Les ${l.de} sont partis. ${l.phrase}${l.possible ? '' : ' Tu n’as pas assez de pièces.'}`)));
        poserQuestion();
        const b = bouton('principal', () => { f.racheter(); prochain = 0; }, 'Racheter');
        b.disabled = !l.possible;
        if (f.lireQuestion()) b.setAttribute('aria-expanded', 'true');
        pied.classList.add('demande');
        return void pied.replaceChildren(bouton('', () => f.fermer(), 'Plus tard'), b);
      }
      const v = f.lire();
      if (!v) return f.fermer();
      const enDemande = v.etape === 'arrive' || v.etape === 'attend';
      const c = v.compte;
      const auMarche = c && !c.demande ? lireAuVillage(session.partie.etat) : undefined;
      const veut = auMarche?.bras;
      const pret = auMarche?.emprunt?.famille === v.id ? auMarche.emprunt : null;
      const bras = veut?.etape === 'demande' && veut.famille === v.id ? veut : null;
      const nommable = f.nommable(v.id);
      const leurs = noms.ligne(v.id);
      const cle = JSON.stringify([nommable, f.noms, leurs?.textContent, f.lireQuestion(), bras, pret, c?.argent.dette, Math.round(v.bourse), v.nom, v.etape, v.phrase, v.chantier, v.loyer, v.loyerDit, c && [Math.round(c.bonheur), c.cause, c.vivres, c.toitFuit, c.demande, c.du, c.don, c.cadeau, c.renvoyable], f.carte!.details && c?.an, f.carte!.details, f.carte!.details && v.membres, session.toits.has(v.maisonId ?? '')]);
      if (cle === vu) return;
      vu = cle;
      poserQuestion();
      titre.textContent = plume.firstElementChild!.textContent = enDemande ? `Famille ${v.nom}` : `Les ${v.nom}`;
      [titre.hidden, plume.hidden] = [nommable, !nommable];
      plume.setAttribute('aria-label', `Les ${v.nom}. Changer leur nom, ou celui de leur maison`);
      plume.setAttribute('aria-expanded', String(f.noms));
      noms.suivre(v.id, v.nom);
      element.setAttribute('aria-label', titre.textContent);
      infos.setAttribute('aria-pressed', String(f.carte!.details));
      peintre.oublier(corps);
      corps.replaceChildren(...(f.carte!.details ? details(v) : enDemande ? demande(v) : [...chezEux(v), ...(leurs ? [leurs] : [])]), h('p', 'mot-famille', insecables(`${pret ? `Ils n’ont presque plus rien. « Nous prêterais-tu ${pret.somme} pièces ? »` : bras ? `Ils ont trop d’ouvrage : ils voudraient ${bras.personne} pendant ${bras.jours} jours, et te donneraient ${bras.prix} pièces.` : v.phrase}${enDemande || v.terre?.startsWith('Terre louée') || v.terre === 'Dans une maison à toi' ? ` ${v.loyerDit}` : ''}`)));
      const toit = v.maisonId && !v.chantier && v.etape !== 'emmenage';
      pied.classList.toggle('demande', enDemande || !!c?.demande);
      const donner = (texte: string): HTMLButtonElement => { const b = bouton('principal', () => { f.donnerVivres(); prochain = 0; vu = ''; }, texte); b.disabled = !c!.don.possible; return b; };
      if (c && f.carte!.details && v.etape === 'installee') {
        const offrir = action(iconeRoyaume('coeur'), 'Offrir', () => { f.offrir(); prochain = 0; vu = ''; });
        offrir.toggleAttribute('disabled', !!c.cadeau.refus);
        pied.classList.remove('demande');
        const grand = MA_FAMILLE_BRANCHEE ? v.membres.find((x) => peutPlaire(session.partie.etat, x.id)) : undefined;
        return void pied.replaceChildren(...(grand ? [action('moi', grand.nom, () => session.maFamille.ouvrir(grand.id))] : []), offrir, ...(c.renvoyable ? [action('charrette', 'Renvoyer', () => { f.renvoyer(); prochain = 0; })] : []));
      }
      if (pret) {
        pied.classList.add('demande');
        return void pied.replaceChildren(bouton('', () => { f.repondreEmprunt(false); prochain = 0; vu = ''; }, 'Refuser'), bouton('principal', () => { f.repondreEmprunt(true); prochain = 0; vu = ''; }, `Prêter ${pret.somme} pièces`));
      }
      if (bras) {
        pied.classList.add('demande');
        return void pied.replaceChildren(bouton('', () => { f.repondreBras(false); prochain = 0; vu = ''; }, 'Refuser'), bouton('principal', () => { f.repondreBras(true); prochain = 0; vu = ''; }, `Accepter, ${bras.prix} pièces`));
      }
      if (c?.demande) return void pied.replaceChildren(bouton('', () => f.refuserAide(), 'Refuser'), donner(c.don.possible ? `Donner ${c.don.jours} jour${s(c.don.jours)}` : 'Rien à donner'));
      const refus = bouton('', () => { f.refuser(); prochain = 0; }, 'Refuser');
      if (f.lireQuestion()) refus.setAttribute('aria-expanded', 'true');
      pied.replaceChildren(...(enDemande
        ? [refus, bouton('principal', () => f.choisirOu(), 'Choisir où')]
        : v.etape === 'repart' ? [] : [
          ...(c ? [((a) => { a.toggleAttribute('disabled', !c.don.possible); return a; })(action('legumes', 'Donner', () => { f.donnerVivres(); prochain = 0; vu = ''; }))] : []), action('regarder', 'Suivre', () => f.suivre()), ...(toit ? [action('toit', c ? 'Toit' : session.toits.has(v.maisonId!) ? 'Fermer le toit' : 'Ouvrir le toit', () => { session.basculerToitDe(v.maisonId!); prochain = 0; vu = ''; })] : []), ...(nommable ? [action('plume', 'Nommer', nommer)] : []),
        ]));
    },
  };
}
