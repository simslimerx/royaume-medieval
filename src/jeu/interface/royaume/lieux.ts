import type { EtatJeu } from '../../contrat';
import { h } from '../dom';
import { type NomIcone, icone } from '../icones';
import { LETTRES_NOM, nommerLieu } from '../lectures';
import { avisDuNom, texteDuChamp } from '../lieux';
import { type VueLieu, lireLieux } from './donnees-lieux';
import type { Outils, Rubrique } from './outils';
import { creerQui } from './qui';

/** La page « Lieux », dernière de la bulle « Domaine » (chapitre 6) : tous les lieux que l'on nomme, une ligne chacun, une seule ouverte à la fois. Sans pancarte, pas de nom : elle propose d'en poser une. */
const FICHE = 'lieu';
const DESSINS: Readonly<Record<VueLieu['genre'], NomIcone>> = { maison: 'maison', halle: 'reserve', zone: 'lieux', enclos: 'enclos', champ: 'ble', atelier: 'marteau' };

export function creerLieux(o: Outils): Rubrique {
  const { std } = o;
  const qui = creerQui(o);
  let etat: EtatJeu;
  let vue: VueLieu[] = [];

  function fiche(l: VueLieu): (HTMLElement | null)[] {
    const faits = [...(l.dorment.length ? [['Dorment là', l.dorment.join(', ')] as const] : []), ...(l.travaillent.length ? [['Y travaille', l.travaillent.join(', ')] as const] : [])];
    const { planter, regarder } = o;
    return [
      l.sans ? std.ligne({ titre: 'Pas de pancarte', sous: 'Il en faut une pour le nommer', boutons: [planter && o.peutAgir ? std.bouton({ texte: 'Poser', cle: `planter/${l.cle}`, dit: `Poser une pancarte pour nommer : ${l.nom}. 3 bûches`, faire: () => planter(l.cle) }) : null] })
        : o.peutAgir ? qui.nommer({ cle: l.cle, dit: `Le nom de ce lieu : ${l.nom}`, invite: 'Son nom', actuel: texteDuChamp(etat, l.cle), max: LETTRES_NOM.lieu, avis: (v) => avisDuNom(etat, l.cle, v), garder: (v) => void o.agir((e) => nommerLieu(e, l.cle, v)) }) : null,
      faits.length ? qui.faits(faits) : null,
      qui.gestes(std.bouton({ texte: 'Voir', cle: `lieu/voir/${l.cle}`, dit: `Voir sur la carte : ${l.nom}`, clair: true, faire: () => (regarder ? regarder(l.cle, l.ou) : o.montrer(`lieu/voir/${l.cle}`, l.ou)) })),
    ];
  }
  const ligne = (l: VueLieu): HTMLElement[] => {
    const r = qui.ligne({ groupe: FICHE, id: l.cle, dessin: icone(DESSINS[l.genre]), nom: l.nom, sous: l.sous, fiche: () => fiche(l) });
    if (l.sans) r[0]!.classList.add('sans-pancarte');
    return r;
  };
  const section = (titre: string, l: readonly VueLieu[]): HTMLElement | null => std.section(titre, l.flatMap(ligne));
  return {
    lire(e) {
      etat = e;
      vue = lireLieux(e);
      return vue;
    },
    corps() {
      const de = (...g: VueLieu['genre'][]): VueLieu[] => g.flatMap((x) => vue.filter((l) => l.genre === x));
      const maisons = de('maison');
      if (!vue.length) return std.page('gens-r lieux-r', h('section', '', h('h2', '', 'Lieux'), o.vide('Rien à nommer pour le moment : bâtis une maison, ou trace un champ.')));
      return std.page('gens-r lieux-r', std.colonnes([section('Maisons', [...maisons.filter((l) => l.chez === undefined), ...maisons.filter((l) => l.chez !== undefined)]), section('Zones communes', de('zone'))], [section('Travail', de('halle', 'atelier', 'enclos', 'champ'))]));
    },
    reculer: () => false,
    ouvrir(sujet) {
      qui.oublier();
      if (sujet?.ecran !== 'lieu') return;
      std.plis.choisir(FICHE, sujet.id);
      qui.amener(`${FICHE}/${sujet.id}`);
    },
  };
}
