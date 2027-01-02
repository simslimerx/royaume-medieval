import type { Devis } from './devis';
import { bouton, h } from './dom';
import type { ChoixSol } from './plancher';
import { insecables } from './mode';

/** Dans le bandeau du haut, ce que la ligne du prix ne dit pas : d'où vient ce qui manque, l'hiver, le plancher, pourquoi c'est refusé. */
export const aDireDuDevis = (d: Devis | null): boolean => !!d && !!(d.sol || d.hiver || d.raison || d.sources.length);
export interface BandeauDevis {
  element: HTMLElement;
  montrer(d: Devis | null): void;
}
const CHOIX: Readonly<Record<ChoixSol, string>> = { reste: 'Terre battue pour le reste', tout: 'Tout en terre battue' };
/** Le doigt qui vient de fermer la maison est parfois juste dessous : pendant ce temps (ms), ce n'est pas le bouton qu'il touchait. */
const TROP_TOT = 500;
export function creerBandeauDevis(changerSol: (choix: ChoixSol, maisonId: string) => void, maintenant: () => number = () => performance.now()): BandeauDevis {
  const element = h('span', 'devis');
  element.hidden = true;
  let vu = '';
  /** Quand ces boutons ont paru ; absent : ils n'y sont pas. */
  let paru: number | undefined;
  return {
    element,
    montrer(d) {
      element.hidden = !aDireDuDevis(d);
      paru = d?.sol?.maisonId === undefined ? undefined : (paru ?? maintenant());
      const cle = JSON.stringify(d);
      if (!d || cle === vu) return;
      vu = cle;
      element.replaceChildren(
        ...(d.sol ? [h('span', `raison-devis${d.sol.bloque ? ' hiver' : ''}`, insecables(d.sol.phrase)), ...(d.sol.maisonId === undefined ? [] : [h('span', 'choix-sol', ...d.sol.choix.map((c) => bouton('', () => { if (paru !== undefined && maintenant() - paru > TROP_TOT) changerSol(c, d.sol!.maisonId!); }, CHOIX[c])))])] : []),
        // D'où vient ce qui manque : c'est ce qu'un débutant ne devine pas.
        ...(d.hiver ? [h('span', 'raison-devis hiver', insecables(d.hiver))] : []),
        ...(d.raison ? [] : (d.sol ? d.sources.slice(0, 1) : d.sources).map((x) => h('span', 'raison-devis', insecables(`Il manquera ${x}.`)))),
        ...(d.raison ? [h('span', 'raison-devis', insecables(d.raison))] : []));
    },
  };
}
