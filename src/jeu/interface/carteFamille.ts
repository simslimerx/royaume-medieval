import type { Peintre } from '../../catalogue/peintre';
import { bouton, h } from './dom';
import { type NomIcone, icone } from './icones';
import { type VueFamille, gens } from './lectures';
import { insecables } from './mode';
import { iconeRoyaume } from './royaume/icones';
import { portrait } from './royaume/images';
import type { Session } from './session';

/**
 * La petite carte d'une famille (maquettes b16) : une demande, avec Refuser et Choisir où ; ou une famille installée. Le « i » montre ses membres, son
 * caractère et ses goûts. Seul ce que le jeu fait déjà s'y lit.
 */
const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
const s = (n: number): string => (n > 1 ? 's' : '');

export function creerCarteFamille(session: Session, peintre: Peintre, o: { nommer(id: string, nom: string): void }): { element: HTMLElement; suivre(maintenant: number): void } {
  const f = session.familles;
  const titre = h('b', '');
  const infos = bouton('infos-famille', () => { if (f.carte) { f.carte = { ...f.carte, details: !f.carte.details }; prochain = 0; } }, iconeRoyaume('savoir'));
  infos.setAttribute('aria-label', 'En savoir plus');
  const fermer = bouton('fermer', () => f.fermer(), icone('croix'));
  fermer.setAttribute('aria-label', 'Fermer');
  const corps = h('div', 'corps-famille');
  const pied = h('div', 'pied-famille');
  const element = h('div', 'carte-famille', h('div', 'tete-crans', h('p', '', titre), infos, fermer), corps, pied);
  element.hidden = true;
  element.setAttribute('role', 'dialog');
  let vu = '';
  let prochain = 0;
  let appui = false;
  element.addEventListener('pointerdown', () => { appui = true; });
  for (const fin of ['pointerup', 'pointercancel', 'pointerleave'] as const) element.addEventListener(fin, () => { appui = false; });

  const ligne = (ic: NomIcone | Element, nom: string, valeur = '', classe = ''): HTMLElement => h('div', 'ligne-famille', typeof ic === 'string' ? icone(ic) : ic, h('span', '', insecables(nom)), h('b', classe, insecables(valeur)));
  const demande = (v: VueFamille): HTMLElement[] => [
    ligne('marteau', `${majuscule(v.metier)}, ${v.fortune}`, `${v.ames} âme${s(v.ames)}${v.enfants ? `, ${v.enfants} enfant${s(v.enfants)}` : ''}`), ligne('moi', 'Caractère', v.caractere), ligne(iconeRoyaume('coffre'), 'Leur bourse', `${v.bourse} pièces`),
    ligne('agrandir', 'Veut une terre', `${v.surface} m²`), ligne('commerce', 'Paiera par an', `environ ${v.loyer} pièces`, 'bon'),
  ];
  const chezEux = (v: VueFamille): HTMLElement[] => {
    const chef = gens(session.partie.etat).find((g) => g.famille === v.id);
    const plein = h('i', '');
    plein.style.width = `${Math.round((v.chantier?.part ?? 0) * 100)}%`;
    return [
      ligne(chef ? portrait(peintre, `famille/${v.id}`, v.nom, chef.personne) : 'moi', `${majuscule(v.metier)}, ${v.fortune}`, `${v.ames} âme${s(v.ames)}`),
      ...(v.chantier ? [h('div', 'ligne-famille', icone('maison'), h('span', '', `${v.chantier.nom}`, h('span', 'jauge-recolte', plein)), h('b', '', `${v.chantier.numero} sur 10`))] : []),
      ...(v.terre ? [ligne('terrain', v.terre)] : []),
      ...(v.terre && !/achet/.test(v.terre) ? [ligne('commerce', 'Loyer par an', `${v.loyer} pièces`)] : []),
    ];
  };
  const details = (v: VueFamille): HTMLElement[] => [
    ...v.membres.map((m) => ligne('moi', `${m.nom}, ${m.age} ans`, m.fait || m.quoi)), h('p', 'mot-famille', insecables(`${v.caractere} : ${v.caracterePhrase.charAt(0).toLowerCase()}${v.caracterePhrase.slice(1)} Ils aiment ${v.gouts}.`)),
  ];
  const action = (ic: NomIcone, dire: string, faire: () => void): HTMLElement => bouton('action-meuble', faire, icone(ic), h('span', '', dire));
  return {
    element,
    suivre(maintenant) {
      const la = !!f.carte && session.visite && !session.tiroir && !f.trace;
      if (element.hidden === la) { element.hidden = !la; vu = ''; prochain = 0; }
      if (!la || maintenant < prochain || appui) return;
      prochain = maintenant + 500;
      const v = f.lire();
      if (!v) return f.fermer();
      const enDemande = v.etape === 'arrive' || v.etape === 'attend';
      const cle = JSON.stringify([v.nom, v.etape, v.phrase, v.chantier, f.carte!.details, f.carte!.details && v.membres, session.toits.has(v.maisonId ?? '')]);
      if (cle === vu) return;
      vu = cle;
      titre.textContent = enDemande ? `Famille ${v.nom}` : `Les ${v.nom}`;
      element.setAttribute('aria-label', titre.textContent);
      infos.setAttribute('aria-pressed', String(f.carte!.details));
      peintre.oublier(corps);
      corps.replaceChildren(...(f.carte!.details ? details(v) : enDemande ? demande(v) : chezEux(v)), h('p', 'mot-famille', insecables(`${v.phrase}${enDemande || v.terre?.startsWith('Terre louée') || v.terre === 'Dans une maison à toi' ? ` ${v.loyerDit}` : ''}`)));
      const toit = v.maisonId && !v.chantier && v.etape !== 'emmenage';
      pied.classList.toggle('demande', enDemande);
      pied.replaceChildren(...(enDemande
        ? [bouton('', () => f.refuser(), 'Refuser'), bouton('principal', () => f.choisirOu(), 'Choisir où')]
        : v.etape === 'repart' ? [] : [
          action('regarder', 'Suivre', () => f.suivre()), ...(toit ? [action('toit', session.toits.has(v.maisonId!) ? 'Fermer le toit' : 'Ouvrir le toit', () => { session.basculerToitDe(v.maisonId!); prochain = 0; vu = ''; })] : []), action('plume', 'Nommer', () => o.nommer(v.id, v.nom)),
        ]));
    },
  };
}
