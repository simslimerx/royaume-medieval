import type { Gibier } from '../../../carte/gibier';
import type { Vec } from '../../../rendu/contrat';
import { ICONE_EQUIPEMENT } from '../chasse';
import { bouton, h } from '../dom';
import { icone } from '../icones';
import { type VueChasse, type VueEquipement, CHIEN, EQUIPEMENTS_CHASSE, annulerEquipement, commanderEquipement, lireChasse } from '../lectures';
import type { Outils, Rubrique } from './outils';

/** La page « Chasse » (`docs/maquettes/B/b22-page-chasse.jpg`) : ton équipement, ce qui est permis à tous, ce qui demande un titre. */
export function creerChasse(o: Outils, image: (g: Gibier) => HTMLCanvasElement, chasser?: (groupeId: string, ou: Vec) => void): Rubrique {
  let vue: VueChasse | null = null;
  const barre = (part: number, classe = ''): HTMLElement => { const i = h('i'); i.style.width = `${Math.round(Math.max(0.03, Math.min(1, part)) * 100)}%`; return h('div', `jauge-r ${classe}`.trim(), i); };
  const texte = (nom: string, sous: string, manque = false, ...suite: (HTMLElement | null)[]): HTMLElement => h('div', 'texte-r', h('p', '', h('b', '', nom), h('span', manque ? 'manque-r' : 'doux', sous)), ...suite);
  function equipement(e: VueEquipement): HTMLElement {
    const enCours = e.avancement !== undefined;
    const besoin = EQUIPEMENTS_CHASSE[e.type];
    const sous = enCours ? (e.raison ?? (e.avancement! > 0 ? `En train de se faire : ${Math.round(e.avancement! * 100)} %` : 'Demandé : quelqu’un va s’y mettre.')) : e.nombre ? e.sert : (e.raison ?? `${e.sert} ${e.heures} h d’ouvrage.`);
    const b = !o.peutAgir ? null : enCours
      ? bouton('plat-r', () => void o.agir((x) => annulerEquipement(x, e.facon!), 'C’est arrêté. Ce qui était pris revient dans la réserve.'), 'Arrêter')
      : e.nombre && e.etat > 0.4 ? null : bouton('plat-r', () => void o.agir((x) => commanderEquipement(x, e.type), besoin.requis ? 'C’est demandé.' : 'Il s’y met.'), 'Faire');
    if (b) { b.dataset.cle = `chasse/${e.type}`; b.setAttribute('aria-label', `${b.textContent} : ${e.nom}`); b.disabled = !enCours && !e.possible; }
    return h('div', 'ligne-r', icone(ICONE_EQUIPEMENT[e.type]), texte(`${e.nom}${e.nombre > 1 ? ` (${e.nombre})` : ''}`, sous, !e.nombre && !!e.raison, e.nombre && !enCours && besoin.essais ? barre(e.etat, e.etat < 0.2 ? 'mal' : e.etat < 0.4 ? 'gene' : '') : enCours ? barre(e.avancement!) : null), b);
  }
  const bete = (g: VueChasse['gibiers'][number]): HTMLElement => {
    const b = g.proche && (chasser ? bouton('plat-r', () => chasser(g.proche!.id, { x: g.proche!.x, y: g.proche!.y }), 'Voir') : o.voir(`gibier/${g.gibier}`, g.nom, g.proche));
    if (b) { b.dataset.cle = `gibier/${g.gibier}`; b.setAttribute('aria-label', `Voir : ${g.nom}`); }
    return h('div', 'ligne-r', image(g.gibier), texte(g.nom, `${g.pret ? '' : 'Il te faut : '}${g.avec}`, !g.pret, h('span', `doux etat-gibier${g.rare ? ' rare' : ''}`, `${g.etat}${g.proche && !g.rare ? `, à ${Math.max(5, Math.round(g.proche.d / 10) * 10)} m` : ''}${g.prises ? ` · ${g.prises} prise${g.prises > 1 ? 's' : ''}` : ''}`)), b ?? null);
  };
  function corps(): HTMLElement {
    const v = vue;
    if (!v) return o.vide('Rien à montrer pour le moment.');
    const c = v.chien;
    const chien = h('div', 'ligne-r', icone('sabot'), 'seances' in c
      ? texte('Ton chien', c.dresse ? 'Dressé : plus de chances contre le lièvre, le faisan et le renard.' : `${c.seances} leçon${c.seances > 1 ? 's' : ''} sur ${CHIEN.seances}. ${c.faitDuJour ? 'La suite demain.' : 'Tiens le doigt sur lui pour continuer.'}`, false, c.dresse ? null : barre(c.seances / CHIEN.seances))
      : texte('Un chien de chasse', c.possible ? 'Tiens le doigt sur ton chien, puis choisis Dresser.' : (c.raison ?? ''), !c.possible));
    return h('div', 'colonnes-r', h('div', '',
      v.blesses.length ? o.section('Blessés', o.cadre('', v.blesses.map((b) => h('div', 'ligne-r', icone('moi'), texte(b.nom, `Encore ${b.jours} jour${b.jours > 1 ? 's' : ''} à la moitié de son ouvrage.`, true))))) : null,
      o.section('Ton équipement', v.equipement.length ? o.cadre('', v.equipement.map(equipement)) : o.vide('Une fronde se fait au niveau 1, avec un bout de peau.')),
      o.section('Ce qui aide', o.cadre('', [chien, ...v.affuts.map((a, i) => h('div', 'ligne-r', icone('foin'), texte('Un affût', `Il tient encore ${a.jours} jour${a.jours > 1 ? 's' : ''}.`), o.voir(`affut/${i}`, 'l’affût', a))),
        h('div', 'ligne-r', icone('collet'), texte('Collets', v.collets ? `${v.collets} en tout. Ils prennent lapins et lièvres, même au printemps.` : 'Aucun. En Agir, tiens le doigt sur l’herbe, puis choisis Poser un collet.'))]))),
      h('div', '', o.section('Permis à tous', o.cadre('gibiers-r', v.gibiers.filter((g) => !g.titre).map(bete))),
      o.section('Avec un titre', v.titre ? null : h('p', 'doux', 'Le gros gibier est aux nobles : dès Écuyer, niveau 21.'), o.cadre(`gibiers-r${v.titre ? '' : ' gris-r'}`, v.gibiers.filter((g) => g.titre).map(bete)))));
  }
  return { lire(etat) { return (vue = lireChasse(etat)); }, corps, reculer: () => false, ouvrir() {} };
}
