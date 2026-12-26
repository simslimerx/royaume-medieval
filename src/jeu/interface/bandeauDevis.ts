import type { Peintre } from '../../catalogue/peintre';
import { quantiteEnClair } from '../../economie';
import type { Devis } from './devis';
import { bouton, h } from './dom';
import type { ChoixSol } from './plancher';
import { icone } from './icones';
import { insecables } from './mode';
import { imageRessource } from './royaume/images';

/** Le devis, dans le bandeau du haut : ce qu'il faut, et en rouge ce qui manque. */
export interface BandeauDevis {
  element: HTMLElement;
  montrer(d: Devis | null): void;
}
const CHOIX: Readonly<Record<ChoixSol, string>> = { reste: 'Terre battue pour le reste', tout: 'Tout en terre battue' };
/** Le doigt qui vient de fermer la maison est parfois juste dessous : pendant ce temps (ms), ce n'est pas le bouton qu'il touchait. */
const TROP_TOT = 500;
export function creerBandeauDevis(peintre: Peintre, changerSol: (choix: ChoixSol, maisonId: string) => void, maintenant: () => number = () => performance.now()): BandeauDevis {
  const element = h('span', 'devis');
  element.hidden = true;
  let vu = '';
  /** Quand ces boutons ont paru ; absent : ils n'y sont pas. */
  let paru: number | undefined;
  return {
    element,
    montrer(d) {
      element.hidden = !d;
      paru = d?.sol?.maisonId === undefined ? undefined : (paru ?? maintenant());
      const cle = JSON.stringify(d);
      if (!d || cle === vu) return;
      vu = cle;
      peintre.oublier(element);
      element.replaceChildren(
        ...(d.pieces ?? []).map((p) => {
          const puce = h('span', `puce piece${p.depasse ? ' manque' : ''}`, icone(p.icone), h('b', '', p.texte));
          puce.setAttribute('role', 'img');
          puce.setAttribute('aria-label', `${p.dit}${p.depasse ? ', il en faut plus' : ''}`);
          return puce;
        }),
        ...(d.pieces?.length ? [h('span', 'raison-devis', d.lignes.length ? 'De la caravane. En plus :' : d.sol ? 'De la caravane.' : 'Tout vient de la caravane.')] : []),
        ...d.lignes.map((l) => {
          const puce = h('span', `puce${l.manque ? ' manque' : ''}`, imageRessource(peintre, l.ressource), h('b', '', String(l.voulu)), l.apporte ? h('span', '', `${l.apporte} apporté${l.apporte > 1 ? 's' : ''}`) : null, l.manque ? h('span', '', `manque ${l.manque}`) : null);
          puce.setAttribute('role', 'img');
          puce.setAttribute('aria-label', `${quantiteEnClair(l.ressource, l.voulu)}${l.apporte ? `, ${l.apporte} déjà apporté` : ''}${l.manque ? `, il en manque ${l.manque}` : ', tu les as'}`);
          return puce;
        }),
        ...(d.sol ? [h('span', `raison-devis${d.sol.bloque ? ' hiver' : ''}`, insecables(d.sol.phrase)), ...(d.sol.maisonId === undefined ? [] : [h('span', 'choix-sol', ...d.sol.choix.map((c) => bouton('', () => { if (paru !== undefined && maintenant() - paru > TROP_TOT) changerSol(c, d.sol!.maisonId!); }, CHOIX[c])))])] : []),
        // D'où vient ce qui manque : c'est ce qu'un débutant ne devine pas.
        ...(d.hiver ? [h('span', 'raison-devis hiver', insecables(d.hiver))] : []),
        ...(d.raison ? [] : (d.sol ? d.sources.slice(0, 1) : d.sources).map((x) => h('span', 'raison-devis', insecables(`Il manquera ${x}.`)))),
        ...(d.raison ? [h('span', 'raison-devis', insecables(d.raison))] : []));
    },
  };
}
