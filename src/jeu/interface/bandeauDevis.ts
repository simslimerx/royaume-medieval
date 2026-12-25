import type { Peintre } from '../../catalogue/peintre';
import { quantiteEnClair } from '../../economie';
import type { Devis } from './devis';
import { h } from './dom';
import { icone } from './icones';
import { insecables } from './mode';
import { imageRessource } from './royaume/images';

/** Le devis, dans le bandeau du haut : ce qu'il faut, et en rouge ce qui manque. */
export interface BandeauDevis {
  element: HTMLElement;
  montrer(d: Devis | null): void;
}
export function creerBandeauDevis(peintre: Peintre): BandeauDevis {
  const element = h('span', 'devis');
  element.hidden = true;
  let vu = '';
  return {
    element,
    montrer(d) {
      element.hidden = !d;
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
        ...(d.pieces?.length ? [h('span', 'raison-devis', d.lignes.length ? 'De la caravane. En plus :' : 'Tout vient de la caravane.')] : []),
        ...d.lignes.map((l) => {
          const puce = h('span', `puce${l.manque ? ' manque' : ''}`, imageRessource(peintre, l.ressource), h('b', '', String(l.voulu)), l.apporte ? h('span', '', `${l.apporte} apporté${l.apporte > 1 ? 's' : ''}`) : null, l.manque ? h('span', '', `manque ${l.manque}`) : null);
          puce.setAttribute('role', 'img');
          puce.setAttribute('aria-label', `${quantiteEnClair(l.ressource, l.voulu)}${l.apporte ? `, ${l.apporte} déjà apporté` : ''}${l.manque ? `, il en manque ${l.manque}` : ', tu les as'}`);
          return puce;
        }),
        // D'où vient ce qui manque : c'est ce qu'un débutant ne devine pas.
        ...(d.hiver ? [h('span', 'raison-devis hiver', insecables(d.hiver))] : []),
        ...(d.raison ? [] : d.sources.map((x) => h('span', 'raison-devis', insecables(`Il manquera ${x}.`)))),
        ...(d.raison ? [h('span', 'raison-devis', insecables(d.raison))] : []));
    },
  };
}
